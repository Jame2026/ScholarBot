package app

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/routes"

	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/ai/adapters/openai"
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	"github.com/Jame2026/ScholarBot/internal/platform/config"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// The adapters below are the only place where two modules meet. Each one
// implements a small interface that the consuming module defines, so no module
// imports another module's package (ARCHITECTURE.md §6: "Modules talk to each
// other through service interfaces").

// newLLMClient builds the chat adapter.
func newLLMClient(cfg *config.Config) (ai.LLMClient, error) {
	return openai.NewClient(openai.Config{
		Provider:    cfg.LLM.Provider,
		BaseURL:     cfg.LLM.BaseURL,
		APIKey:      cfg.LLM.APIKey,
		AnswerModel: cfg.LLM.AnswerModel,
		CheapModel:  cfg.LLM.CheapModel,
		Timeout:     cfg.LLM.Timeout,
	})
}

// newEmbedder builds the embeddings adapter.
func newEmbedder(cfg *config.Config) (ai.Embedder, error) {
	return openai.NewEmbedder(openai.EmbedderConfig{
		BaseURL:    cfg.LLM.BaseURL,
		APIKey:     cfg.LLM.APIKey,
		Model:      cfg.LLM.EmbeddingModel,
		Dimensions: cfg.LLM.EmbeddingDimensions,
		Timeout:    cfg.LLM.Timeout,
	})
}

// entitlementReader adapts billing's entitlement lookups for the AI and telegram
// modules, both of which only need "is this limit/flag granted".
type entitlementReader struct {
	billing billing.Service
}

// LimitFor returns the numeric limit for a quota key.
func (r *entitlementReader) LimitFor(ctx context.Context, userID int64, key string) (int64, bool, error) {
	entitlements, err := r.billing.EntitlementsFor(ctx, userID)
	if err != nil {
		return 0, false, err
	}
	limit, ok := entitlements.Limit(key)
	return limit, ok, nil
}

// CanFor reports whether a boolean entitlement is granted.
func (r *entitlementReader) CanFor(ctx context.Context, userID int64, key string) (bool, error) {
	return r.billing.Can(ctx, userID, key)
}

// Can reports whether a boolean entitlement is granted, for the telegram module.
func (r *entitlementReader) Can(ctx context.Context, userID int64, key string) (bool, error) {
	return r.billing.Can(ctx, userID, key)
}

// lessonSource adapts the catalog for the AI embedding pipeline.
type lessonSource struct {
	catalog catalog.Service
}

// LoadLessonForEmbedding loads a lesson and its sections in the shape the AI
// module chunks.
func (s *lessonSource) LoadLessonForEmbedding(ctx context.Context, lessonID int64) (*ai.LessonContent, error) {
	lesson, sections, err := s.catalog.GetLesson(ctx, lessonID, true)
	if err != nil {
		return nil, err
	}
	scope, err := s.catalog.ScopeForChapter(ctx, lesson.ChapterID)
	if err != nil {
		return nil, err
	}

	input := &ai.LessonContent{
		LessonID:  lesson.ID,
		Title:     lesson.TitleKm,
		GradeID:   scope.GradeID,
		SubjectID: scope.SubjectID,
		Sections:  make([]ai.LessonSectionInput, 0, len(sections)),
	}
	for _, section := range sections {
		input.Sections = append(input.Sections, ai.LessonSectionInput{
			SectionID: section.ID,
			BodyKm:    section.BodyKm,
		})
	}
	return input, nil
}

// subscriptionLister adapts billing for the notifications reminder job.
type subscriptionLister struct {
	billing billing.Service
}

// ExpiringSoon lists subscriptions whose period ends inside the window.
func (s *subscriptionLister) ExpiringSoon(ctx context.Context, from, to time.Time, limit int) ([]notifications.ExpiringSubscription, error) {
	subscriptions, err := s.billing.SubscriptionsExpiringSoon(ctx, from, to, limit)
	if err != nil {
		return nil, err
	}
	out := make([]notifications.ExpiringSubscription, 0, len(subscriptions))
	for _, subscription := range subscriptions {
		out = append(out, notifications.ExpiringSubscription{
			UserID:   subscription.UserID,
			PublicID: subscription.PublicID,
		})
	}
	return out, nil
}

// accountLookup adapts identity for the telegram module's channel operations.
type accountLookup struct {
	identity identity.Service
}

// ChatIdentifiers returns the bot chat id and Telegram user id for a user.
func (l *accountLookup) ChatIdentifiers(ctx context.Context, userID int64) (int64, int64, bool, error) {
	account, err := l.identity.GetTelegramAccount(ctx, userID)
	if err != nil || account == nil {
		return 0, 0, false, nil
	}
	return account.ChatID, account.TelegramUserID, true, nil
}

// priceQuoter adapts billing for the payments module. The amount always comes
// from plan_prices, never from the client.
type priceQuoter struct {
	billing billing.Service
}

// QuotePrice resolves the authoritative price for a plan price id.
func (q *priceQuoter) QuotePrice(ctx context.Context, planPriceID int64) (int64, string, int64, bool, error) {
	plan, price, err := q.billing.ResolvePrice(ctx, planPriceID)
	if err != nil {
		return 0, "", 0, false, err
	}
	return price.AmountMinor, price.Currency, plan.ID, plan.IsActive && price.IsActive, nil
}

// paidOrderHandler activates or renews the subscription for a paid order. Both
// billing transitions are idempotent, so a replayed webhook is harmless.
type paidOrderHandler struct {
	billing billing.Service
}

// HandleOrderPaid activates the pending subscription or renews an active one.
func (h *paidOrderHandler) HandleOrderPaid(ctx context.Context, event payments.PaidEvent) error {
	if event.SubscriptionID == nil {
		// An order with no subscription means checkout never linked one; the payment
		// is still recorded and reconciliation can flag it for support.
		return nil
	}
	sub, err := h.billing.SubscriptionByID(ctx, *event.SubscriptionID)
	if err != nil {
		return err
	}
	if sub.Status == billing.StatusActive {
		_, err = h.billing.Renew(ctx, sub.ID, "renewal payment "+event.OrderPublicID)
		return err
	}
	_, err = h.billing.Activate(ctx, sub.ID, "payment "+event.OrderPublicID)
	return err
}

// sessionStore adapts identity to the middleware's token/session interface.
type sessionStore struct {
	identity identity.Service
}

func newSessionStore(service identity.Service) routes.SessionStore {
	return &sessionStore{identity: service}
}

// ParseToken validates a bearer token.
func (s *sessionStore) ParseToken(token string) (routes.Actor, error) {
	actor, err := s.identity.AuthenticateToken(context.Background(), token)
	if err != nil {
		return routes.Actor{}, err
	}
	return routes.Actor{UserID: actor.UserID, PublicID: actor.PublicID, Roles: actor.Roles, Permissions: actor.Permissions}, nil
}

// ResolveSession validates a cookie session.
func (s *sessionStore) ResolveSession(rawToken string) (routes.Actor, error) {
	actor, err := s.identity.AuthenticateSession(context.Background(), rawToken)
	if err != nil {
		return routes.Actor{}, err
	}
	return routes.Actor{UserID: actor.UserID, PublicID: actor.PublicID, Roles: actor.Roles, Permissions: actor.Permissions}, nil
}

// catalogReader adapts the catalog service for bot browsing.
type catalogReader struct {
	service catalog.Service
}

// ListGrades returns grades for the bot.
func (r *catalogReader) ListGrades(ctx context.Context) ([]telegram.GradeRef, error) {
	grades, err := r.service.ListGrades(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]telegram.GradeRef, 0, len(grades))
	for _, grade := range grades {
		name := grade.NameKm
		if name == "" {
			name = grade.NameEn
		}
		out = append(out, telegram.GradeRef{ID: grade.ID, Name: name})
	}
	return out, nil
}

// ListSubjects returns subjects for the bot.
func (r *catalogReader) ListSubjects(ctx context.Context) ([]telegram.SubjectRef, error) {
	subjects, err := r.service.ListSubjects(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]telegram.SubjectRef, 0, len(subjects))
	for _, subject := range subjects {
		name := subject.NameKm
		if name == "" {
			name = subject.NameEn
		}
		out = append(out, telegram.SubjectRef{ID: subject.ID, Name: name})
	}
	return out, nil
}

// tutorEnqueuer hands a question to the worker so the bot webhook never waits on
// a model call.
type tutorEnqueuer struct {
	jobs queue.Queue
}

// AskAsync queues a tutor answer job.
func (t *tutorEnqueuer) AskAsync(ctx context.Context, userID int64, question string, gradeID *int64) error {
	_, err := t.jobs.Enqueue(ctx, queue.JobTutorAnswer, map[string]any{
		"user_id":  userID,
		"question": question,
		"grade_id": gradeID,
	})
	return err
}

// embeddingEnqueuer queues lesson embeddings after ingestion commits, so the
// worker never embeds uncommitted content.
type embeddingEnqueuer struct {
	jobs queue.Queue
}

// EnqueueLessonEmbedding queues an embedding job for one lesson.
func (e *embeddingEnqueuer) EnqueueLessonEmbedding(ctx context.Context, lessonID int64) error {
	_, err := e.jobs.Enqueue(ctx, queue.JobEmbedLesson, map[string]any{"lesson_id": lessonID})
	return err
}

// localeTranslator renders bot text from the Khmer/English catalogs.
type localeTranslator struct{}

// Translate returns the localized message for a key.
func (l *localeTranslator) Translate(locale, key string, values map[string]string) string {
	return botCopy(locale, key, values)
}

// ensure slog stays referenced by future adapter logging.
var _ = slog.Default
var _ = strings.TrimSpace
