package app

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	"github.com/Jame2026/ScholarBot/internal/support/khmer"
)

// Service methods the worker and scheduler drive. They live on Container because
// they coordinate more than one module, and coordination is what this package is
// for; the modules themselves stay unaware of each other.

// EmbedLesson chunks a published lesson and stores its embeddings, replacing the
// lesson's previous chunks. It returns the number of chunks written.
//
// Chunking happens here (not in the ai module) because it needs the catalog's
// grade/subject scope and the Khmer chunking rules.
func (c *Container) EmbedLesson(ctx context.Context, lessonID int64) (int, error) {
	if c.Embedder == nil {
		return 0, apperrors.Unavailable("embedding is not configured")
	}

	lesson, sections, err := c.Catalog.GetLesson(ctx, lessonID, true)
	if err != nil {
		return 0, err
	}
	if len(sections) == 0 {
		return 0, nil
	}

	// The curriculum scope is required for retrieval filtering: resolve the
	// lesson's grade and subject through the chapter's curriculum.
	scope, err := c.LessonScope(ctx, lesson.ChapterID)
	if err != nil {
		return 0, err
	}

	type chunkDraft struct {
		sectionID *int64
		index     int
		text      string
		hash      string
		tokens    int
	}
	drafts := make([]chunkDraft, 0, len(sections))
	index := 0
	for i := range sections {
		section := &sections[i]
		pieces := khmer.Chunk(section.BodyKm, 400, 60)
		if len(pieces) == 0 {
			continue
		}
		sectionID := section.ID
		for _, piece := range pieces {
			drafts = append(drafts, chunkDraft{
				sectionID: &sectionID,
				index:     index,
				text:      piece,
				hash:      fmt.Sprintf("%x", khmer.CountGraphemes(piece)),
				tokens:    khmer.EstimateTokens(piece),
			})
			index++
		}
	}
	if len(drafts) == 0 {
		return 0, nil
	}

	texts := make([]string, 0, len(drafts))
	for _, draft := range drafts {
		texts = append(texts, draft.text)
	}
	vectors, err := c.Embedder.Embed(ctx, texts)
	if err != nil {
		return 0, err
	}
	if len(vectors) != len(drafts) {
		return 0, apperrors.Upstream("embedding count mismatch")
	}

	chunks := make([]ai.LessonChunk, 0, len(drafts))
	for i, draft := range drafts {
		chunks = append(chunks, ai.LessonChunk{
			LessonID:        lesson.ID,
			LessonSectionID: draft.sectionID,
			GradeID:         scope.gradeID,
			SubjectID:       scope.subjectID,
			ChunkIndex:      draft.index,
			TextKm:          draft.text,
			TokenCount:      draft.tokens,
			Embedding:       vectors[i],
			EmbeddingModel:  c.Embedder.Model(),
			ContentHash:     draft.hash,
		})
	}

	// Replacing chunks is delete-then-insert per lesson: stale chunks from removed
	// sections must not keep grounding answers.
	if err := c.AIRepo.DeleteChunksForLesson(ctx, lesson.ID); err != nil {
		return 0, err
	}
	if err := c.AIRepo.UpsertChunks(ctx, chunks); err != nil {
		return 0, err
	}
	return len(chunks), nil
}

// lessonScope holds a lesson's grade and subject for retrieval filtering.
type lessonScope struct {
	gradeID   int64
	subjectID int64
}

// LessonScope resolves the grade and subject of a lesson through its chapter.
func (c *Container) LessonScope(ctx context.Context, chapterID int64) (lessonScope, error) {
	scope, err := c.Catalog.ScopeForChapter(ctx, chapterID)
	if err != nil {
		return lessonScope{}, err
	}
	return lessonScope{gradeID: scope.GradeID, subjectID: scope.SubjectID}, nil
}

// SyncChannelMembers reconciles subscribers-only channel membership with
// entitlements: lapsed members are removed, eligible students are invited.
func (c *Container) SyncChannelMembers(ctx context.Context) error {
	channel, err := c.TelegramRepo().FindChannelByKind(ctx, telegram.KindSubscribersOnly)
	if err != nil {
		if apperrors.Is(err, apperrors.CodeNotFound) {
			return nil // No subscribers-only channel is configured.
		}
		return err
	}

	entitlementKey := "channel_access"
	if channel.RequiredEntitlement != nil && *channel.RequiredEntitlement != "" {
		entitlementKey = *channel.RequiredEntitlement
	}

	members, err := c.TelegramRepo().ListMembersByStatus(ctx, channel.ID, telegram.MemberJoined, 200)
	if err != nil {
		return err
	}

	for _, member := range members {
		can, canErr := c.Billing.Can(ctx, member.UserID, entitlementKey)
		if canErr != nil {
			c.Log.WarnContext(ctx, "app: entitlement check failed during channel sync",
				slog.Int64("user_id", member.UserID), slog.String("error", canErr.Error()))
			continue
		}
		if can {
			continue
		}
		account, accountErr := c.Identity.GetTelegramAccount(ctx, member.UserID)
		if accountErr != nil || account == nil {
			continue
		}
		if c.TelegramBot != nil {
			if kickErr := c.TelegramBot.KickChatMember(ctx, channel.TelegramChatID, account.TelegramUserID); kickErr != nil {
				c.Log.WarnContext(ctx, "app: failed to remove lapsed channel member",
					slog.Int64("user_id", member.UserID), slog.String("error", kickErr.Error()))
				continue
			}
		}
		if err := c.TelegramRepo().UpdateMemberStatus(ctx, member.ID, telegram.MemberRemoved, c.Clock.Now()); err != nil {
			return err
		}
	}
	return nil
}

// DispatchChannelPost sends one scheduled broadcast post and records the result.
func (c *Container) DispatchChannelPost(ctx context.Context, postID int64) error {
	post, err := c.TelegramRepo().FindPost(ctx, postID)
	if err != nil {
		return err
	}
	if post.Status != telegram.PostScheduled {
		return nil // Idempotent: already sent, cancelled or failed.
	}
	channel, err := c.TelegramRepo().FindChannel(ctx, post.ChannelID)
	if err != nil {
		return err
	}
	if c.TelegramBot == nil {
		return apperrors.Unavailable("telegram bot is not configured")
	}

	if _, sendErr := c.TelegramBot.SendMessage(ctx, channel.TelegramChatID, post.BodyKm); sendErr != nil {
		if markErr := c.TelegramRepo().MarkPostStatus(ctx, post.ID, telegram.PostFailed); markErr != nil {
			c.Log.ErrorContext(ctx, "app: failed to record failed channel post", slog.String("error", markErr.Error()))
		}
		return sendErr
	}

	// The Bot API does not return the message id through our SendMessage contract,
	// so 0 is recorded; the post is marked sent regardless.
	return c.TelegramRepo().MarkPostSent(ctx, post.ID, 0, c.Clock.Now())
}

// DispatchDueChannelPosts sends every scheduled post whose time has come.
func (c *Container) DispatchDueChannelPosts(ctx context.Context, limit int) (int, error) {
	posts, err := c.TelegramRepo().DuePosts(ctx, c.Clock.Now(), limit)
	if err != nil {
		return 0, err
	}
	sent := 0
	for _, post := range posts {
		if err := c.DispatchChannelPost(ctx, post.ID); err != nil {
			c.Log.WarnContext(ctx, "app: failed to dispatch channel post",
				slog.Int64("post_id", post.ID), slog.String("error", err.Error()))
			continue
		}
		sent++
	}
	return sent, nil
}

// PurgeExpiredState removes expired conversation states and tokens.
func (c *Container) PurgeExpiredState(ctx context.Context) error {
	if _, err := c.TelegramRepo().PurgeExpiredStates(ctx, c.Clock.Now()); err != nil {
		return err
	}
	_, err := c.Identity.PurgeExpiredTokens(ctx)
	return err
}

// ProcessPendingWebhooks drains webhook rows whose queued processing was lost.
func (c *Container) ProcessPendingWebhooks(ctx context.Context, limit int) (int, error) {
	pending, err := c.Payments.ProcessPendingWebhooks(ctx, limit)
	if err != nil {
		return 0, err
	}
	return pending, nil
}

// NotifySubscriptionExpiring queues renewal reminders for subscriptions ending
// in the next three days. Deduped per subscription and day so a scheduler rerun
// cannot spam the student.
func (c *Container) NotifySubscriptionExpiring(ctx context.Context, within time.Duration) (int, error) {
	now := c.Clock.Now()
	subscriptions, err := c.Billing.SubscriptionsExpiringSoon(ctx, now, now.Add(within), 200)
	if err != nil {
		return 0, err
	}
	queued := 0
	for _, subscription := range subscriptions {
		dedupeKey := fmt.Sprintf("expiring:%s:%s", subscription.PublicID, now.Format("2006-01-02"))
		if _, enqueueErr := c.Notifications.Enqueue(ctx, notifications.SendRequest{
			UserID:      subscription.UserID,
			TemplateKey: notifications.TemplateSubscriptionExpiring,
			Payload:     map[string]any{"subscription_id": subscription.PublicID},
			DedupeKey:   dedupeKey,
		}); enqueueErr != nil {
			c.Log.WarnContext(ctx, "app: failed to queue expiry reminder",
				slog.String("subscription", subscription.PublicID), slog.String("error", enqueueErr.Error()))
			continue
		}
		queued++
	}
	return queued, nil
}
