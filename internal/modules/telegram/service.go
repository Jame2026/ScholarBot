package telegram

import (
	"context"
	"log/slog"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
)

// Entitlements answers the access questions channel membership depends on. The
// billing module implements it through an adapter, so this module never reads
// subscription tables.
type Entitlements interface {
	Can(ctx context.Context, userID int64, key string) (bool, error)
}

// AccountLookup resolves the Telegram identifiers for a user. The identity module
// implements it through an adapter.
type AccountLookup interface {
	// ChatIdentifiers returns the bot chat id and the Telegram user id.
	ChatIdentifiers(ctx context.Context, userID int64) (chatID int64, telegramUserID int64, ok bool, err error)
}

// DefaultChannelEntitlement is the entitlement that grants subscribers-only
// channel access when a channel does not name its own.
const DefaultChannelEntitlement = "channel_access"

// Service owns channel membership sync and scheduled posts.
type Service interface {
	// SyncChannelMembers removes members whose entitlement lapsed and reports how
	// many were removed. It is idempotent and safe to re-run.
	SyncChannelMembers(ctx context.Context) (removed int, err error)
	// DispatchChannelPost sends one scheduled post.
	DispatchChannelPost(ctx context.Context, postID int64) error
	// DispatchDueChannelPosts sends every post whose time has come.
	DispatchDueChannelPosts(ctx context.Context, limit int) (int, error)
	// PurgeExpiredStates deletes conversation states past their expiry.
	PurgeExpiredStates(ctx context.Context) (int64, error)
}

// NewService wires the channel service.
func NewService(
	repo Repository,
	client Client,
	entitlements Entitlements,
	accounts AccountLookup,
	clk clock.Clock,
	log *slog.Logger,
) Service {
	if log == nil {
		log = slog.Default()
	}
	return &service{repo: repo, client: client, entitlements: entitlements, accounts: accounts, clock: clk, log: log}
}

type service struct {
	repo         Repository
	client       Client
	entitlements Entitlements
	accounts     AccountLookup
	clock        clock.Clock
	log          *slog.Logger
}

// SyncChannelMembers reconciles subscribers-only channel membership with
// entitlements. Removal is driven by entitlements, never by plan name
// (CONVENTIONS.md §6), and every change is recorded on the membership row.
func (s *service) SyncChannelMembers(ctx context.Context) (int, error) {
	channel, err := s.repo.FindChannelByKind(ctx, KindSubscribersOnly)
	if err != nil {
		if apperrors.Is(err, apperrors.CodeNotFound) {
			return 0, nil // No subscribers-only channel is configured.
		}
		return 0, err
	}

	entitlementKey := DefaultChannelEntitlement
	if channel.RequiredEntitlement != nil && *channel.RequiredEntitlement != "" {
		entitlementKey = *channel.RequiredEntitlement
	}

	members, err := s.repo.ListMembersByStatus(ctx, channel.ID, MemberJoined, 200)
	if err != nil {
		return 0, err
	}

	removed := 0
	for _, member := range members {
		can, canErr := s.entitlements.Can(ctx, member.UserID, entitlementKey)
		if canErr != nil {
			s.log.WarnContext(ctx, "telegram: entitlement check failed during channel sync",
				slog.Int64("user_id", member.UserID), slog.String("error", canErr.Error()))
			continue
		}
		if can {
			continue
		}
		if !s.removeMember(ctx, channel, member) {
			continue
		}
		removed++
	}
	return removed, nil
}

// removeMember kicks a lapsed member and records it. A failed upstream call
// leaves the row untouched so the next sync retries it.
func (s *service) removeMember(ctx context.Context, channel *Channel, member ChannelMember) bool {
	if s.client == nil {
		return false
	}
	_, telegramUserID, ok, err := s.accounts.ChatIdentifiers(ctx, member.UserID)
	if err != nil || !ok {
		return false
	}
	if kickErr := s.client.KickChatMember(ctx, channel.TelegramChatID, telegramUserID); kickErr != nil {
		s.log.WarnContext(ctx, "telegram: failed to remove lapsed channel member",
			slog.Int64("user_id", member.UserID), slog.String("error", kickErr.Error()))
		return false
	}
	if err := s.repo.UpdateMemberStatus(ctx, member.ID, MemberRemoved, s.clock.Now()); err != nil {
		s.log.ErrorContext(ctx, "telegram: failed to record channel removal",
			slog.Int64("member_id", member.ID), slog.String("error", err.Error()))
		return false
	}
	return true
}

// DispatchChannelPost sends one scheduled broadcast post and records the result.
func (s *service) DispatchChannelPost(ctx context.Context, postID int64) error {
	post, err := s.repo.FindPost(ctx, postID)
	if err != nil {
		return err
	}
	if post.Status != PostScheduled {
		return nil // Idempotent: already sent, cancelled or failed.
	}
	if s.client == nil {
		return ErrBotNotConfigured
	}
	channel, err := s.repo.FindChannel(ctx, post.ChannelID)
	if err != nil {
		return err
	}
	if _, sendErr := s.client.SendMessage(ctx, channel.TelegramChatID, post.BodyKm); sendErr != nil {
		if markErr := s.repo.MarkPostStatus(ctx, post.ID, PostFailed); markErr != nil {
			s.log.ErrorContext(ctx, "telegram: failed to record failed channel post",
				slog.String("error", markErr.Error()))
		}
		return sendErr
	}
	// SendMessage does not surface the Telegram message id, so 0 is recorded; the
	// post is marked sent regardless.
	return s.repo.MarkPostSent(ctx, post.ID, 0, s.clock.Now())
}

// DispatchDueChannelPosts sends every post whose scheduled time has arrived.
func (s *service) DispatchDueChannelPosts(ctx context.Context, limit int) (int, error) {
	posts, err := s.repo.DuePosts(ctx, s.clock.Now(), limit)
	if err != nil {
		return 0, err
	}
	sent := 0
	for _, post := range posts {
		if dispatchErr := s.DispatchChannelPost(ctx, post.ID); dispatchErr != nil {
			s.log.WarnContext(ctx, "telegram: failed to dispatch channel post",
				slog.Int64("post_id", post.ID), slog.String("error", dispatchErr.Error()))
			continue
		}
		sent++
	}
	return sent, nil
}

// PurgeExpiredStates deletes conversation states past their expiry so multi-step
// flows cannot be resumed days later.
func (s *service) PurgeExpiredStates(ctx context.Context) (int64, error) {
	return s.repo.PurgeExpiredStates(ctx, s.clock.Now())
}
