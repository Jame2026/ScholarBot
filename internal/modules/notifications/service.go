package notifications

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// TemplateKey identifies a localized message template. User-facing text lives in
// i18n catalogs, so a key is all the outbox stores.
type TemplateKey string

// Template keys used by the product flows.
const (
	TemplateSubscriptionActivated TemplateKey = "subscription.activated"
	TemplateSubscriptionRenewed   TemplateKey = "subscription.renewed"
	TemplateSubscriptionExpiring  TemplateKey = "subscription.expiring"
	TemplateSubscriptionExpired   TemplateKey = "subscription.expired"
	TemplatePaymentFailed         TemplateKey = "payment.failed"
	TemplateTutorAnswerReady      TemplateKey = "tutor.answer_ready"
	TemplateChannelInvite         TemplateKey = "channel.invite"
	TemplateQuotaReached          TemplateKey = "tutor.quota_reached"
)

// SendRequest is a request to deliver one message.
type SendRequest struct {
	UserID      int64
	TemplateKey TemplateKey
	Payload     map[string]any
	// DedupeKey prevents the same notification being queued twice for one event
	// (for example a webhook retry). Empty means no dedupe.
	DedupeKey string
}

// Sender delivers a rendered message to a channel.
type Sender interface {
	// Send delivers one message and reports whether the recipient blocked the bot.
	Send(ctx context.Context, msg Delivery) (blocked bool, err error)
}

// Delivery is the rendered message handed to a channel adapter.
type Delivery struct {
	UserID       int64
	TemplateKey  TemplateKey
	Payload      map[string]any
	OutboxID     int64
	Attempt      int
}

// Repository is the persistence boundary for the outbox.
type Repository interface {
	Create(ctx context.Context, message *OutboxMessage) error
	FindByID(ctx context.Context, id int64) (*OutboxMessage, error)
	FindByDedupe(ctx context.Context, userID int64, templateKey, dedupeKey string) (*OutboxMessage, error)
	Update(ctx context.Context, message *OutboxMessage) error
	Due(ctx context.Context, now time.Time, limit int) ([]OutboxMessage, error)
	CountPending(ctx context.Context) (int64, error)
}

// Service is the notifications use-case boundary.
type Service interface {
	Enqueue(ctx context.Context, req SendRequest) (*OutboxMessage, error)
	DispatchDue(ctx context.Context, limit int) (sent, blocked, failed int, err error)
	DispatchOne(ctx context.Context, outboxID int64) error
	PendingCount(ctx context.Context) (int64, error)
}

// NewService wires the notifications service.
func NewService(
	repo Repository,
	sender Sender,
	jobs queue.Queue,
	clk clock.Clock,
	log *slog.Logger,
) Service {
	if log == nil {
		log = slog.Default()
	}
	return &service{repo: repo, sender: sender, jobs: jobs, clock: clk, log: log}
}

type service struct {
	repo   Repository
	sender Sender
	jobs   queue.Queue
	clock  clock.Clock
	log    *slog.Logger
}

// Enqueue stores a message and asks the worker to deliver it. It never sends in
// the request path: callers are webhooks and bot handlers that must respond fast.
func (s *service) Enqueue(ctx context.Context, req SendRequest) (*OutboxMessage, error) {
	if req.UserID <= 0 {
		return nil, apperrors.Validation("user is required for a notification")
	}
	if req.TemplateKey == "" {
		return nil, apperrors.Validation("template key is required for a notification")
	}

	if req.DedupeKey != "" {
		existing, err := s.repo.FindByDedupe(ctx, req.UserID, string(req.TemplateKey), req.DedupeKey)
		if err == nil {
			return existing, nil
		}
		if !apperrors.Is(err, apperrors.CodeNotFound) {
			return nil, err
		}
	}

	payload := req.Payload
	if payload == nil {
		payload = map[string]any{}
	}
	if req.DedupeKey != "" {
		// The dedupe key is stored with the payload so a replay can find the
		// existing row without a schema change.
		payload["dedupe_key"] = req.DedupeKey
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return nil, apperrors.InternalMsg("encode notification payload").WithCause(err)
	}

	message := &OutboxMessage{
		UserID:        req.UserID,
		Channel:       "telegram",
		TemplateKey:   string(req.TemplateKey),
		Payload:       string(encoded),
		Status:        StatusPending,
		NextAttemptAt: s.clock.Now(),
	}
	if err := s.repo.Create(ctx, message); err != nil {
		return nil, err
	}

	if _, err := s.jobs.Enqueue(ctx, queue.JobNotificationSend, map[string]any{"outbox_id": message.ID}); err != nil {
		// The row exists, so the scheduler's retry sweep will still deliver it.
		s.log.ErrorContext(ctx, "notifications: failed to enqueue delivery",
			slog.Int64("outbox_id", message.ID), slog.String("error", err.Error()))
	}
	return message, nil
}

// DispatchOne renders and sends a single outbox row, applying retry/backoff and
// stopping on a blocked bot.
func (s *service) DispatchOne(ctx context.Context, outboxID int64) error {
	message, err := s.repo.FindByID(ctx, outboxID)
	if err != nil {
		return err
	}
	if message.Status == StatusSent || message.Status == StatusBlocked {
		return nil // Idempotent: already delivered or permanently undeliverable.
	}
	if !message.CanRetry() {
		return nil
	}

	message.Status = StatusSending
	message.Attempts++
	if err := s.repo.Update(ctx, message); err != nil {
		return err
	}

	var payload map[string]any
	if err := json.Unmarshal([]byte(message.Payload), &payload); err != nil {
		payload = map[string]any{}
	}

	blocked, sendErr := s.sender.Send(ctx, Delivery{
		UserID:      message.UserID,
		TemplateKey: TemplateKey(message.TemplateKey),
		Payload:     payload,
		OutboxID:    message.ID,
		Attempt:     message.Attempts,
	})

	switch {
	case blocked:
		// A blocked bot must never be retried; the account is marked upstream by
		// the Telegram adapter.
		message.Status = StatusBlocked
		s.log.InfoContext(ctx, "notifications: recipient blocked the bot",
			slog.Int64("outbox_id", message.ID))
	case sendErr != nil:
		message.Status = StatusFailed
		message.NextAttemptAt = s.clock.Now().Add(Backoff(message.Attempts))
		s.log.WarnContext(ctx, "notifications: delivery failed",
			slog.Int64("outbox_id", message.ID),
			slog.Int("attempt", message.Attempts),
			slog.String("error", sendErr.Error()))
	default:
		message.Status = StatusSent
	}
	return s.repo.Update(ctx, message)
}

// DispatchDue sends every message whose backoff has elapsed.
func (s *service) DispatchDue(ctx context.Context, limit int) (sent, blocked, failed int, err error) {
	due, err := s.repo.Due(ctx, s.clock.Now(), limit)
	if err != nil {
		return 0, 0, 0, err
	}
	for _, message := range due {
		if dispatchErr := s.DispatchOne(ctx, message.ID); dispatchErr != nil {
			s.log.ErrorContext(ctx, "notifications: dispatch failed",
				slog.Int64("outbox_id", message.ID), slog.String("error", dispatchErr.Error()))
			failed++
			continue
		}
		// Re-read to report the outcome accurately.
		updated, findErr := s.repo.FindByID(ctx, message.ID)
		if findErr != nil {
			continue
		}
		switch updated.Status {
		case StatusSent:
			sent++
		case StatusBlocked:
			blocked++
		case StatusFailed:
			failed++
		}
	}
	return sent, blocked, failed, nil
}

// PendingCount reports the backlog for metrics and alerts.
func (s *service) PendingCount(ctx context.Context) (int64, error) {
	return s.repo.CountPending(ctx)
}

// NewRepository builds the GORM-backed outbox repository.
func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

type repository struct {
	db *gorm.DB
}

func (r *repository) Create(ctx context.Context, message *OutboxMessage) error {
	if err := r.db.WithContext(ctx).Create(message).Error; err != nil {
		return fmt.Errorf("notifications: create outbox message: %w", err)
	}
	return nil
}

func (r *repository) FindByID(ctx context.Context, id int64) (*OutboxMessage, error) {
	var message OutboxMessage
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&message).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, apperrors.NotFound("notification not found")
		}
		return nil, fmt.Errorf("notifications: find outbox message: %w", err)
	}
	return &message, nil
}

func (r *repository) FindByDedupe(ctx context.Context, userID int64, templateKey, dedupeKey string) (*OutboxMessage, error) {
	var message OutboxMessage
	err := r.db.WithContext(ctx).
		Where("user_id = ? AND template_key = ? AND payload->>'dedupe_key' = ?", userID, templateKey, dedupeKey).
		Take(&message).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, apperrors.NotFound("notification not found")
		}
		return nil, fmt.Errorf("notifications: find outbox message by dedupe key: %w", err)
	}
	return &message, nil
}

func (r *repository) Update(ctx context.Context, message *OutboxMessage) error {
	err := r.db.WithContext(ctx).Model(&OutboxMessage{}).Where("id = ?", message.ID).
		Updates(map[string]any{
			"status":          message.Status,
			"attempts":        message.Attempts,
			"next_attempt_at": message.NextAttemptAt,
			"updated_at":      time.Now().UTC(),
		}).Error
	if err != nil {
		return fmt.Errorf("notifications: update outbox message %d: %w", message.ID, err)
	}
	return nil
}

func (r *repository) Due(ctx context.Context, now time.Time, limit int) ([]OutboxMessage, error) {
	if limit <= 0 {
		limit = 50
	}
	var messages []OutboxMessage
	err := r.db.WithContext(ctx).
		Where("status IN ? AND next_attempt_at <= ?", []string{StatusPending, StatusFailed}, now).
		Order("next_attempt_at ASC").Limit(limit).Find(&messages).Error
	if err != nil {
		return nil, fmt.Errorf("notifications: list due messages: %w", err)
	}
	return messages, nil
}

func (r *repository) CountPending(ctx context.Context) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Model(&OutboxMessage{}).
		Where("status IN ?", []string{StatusPending, StatusFailed}).Count(&total).Error
	if err != nil {
		return 0, fmt.Errorf("notifications: count pending messages: %w", err)
	}
	return total, nil
}
