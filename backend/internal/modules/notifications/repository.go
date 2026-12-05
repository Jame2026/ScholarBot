package notifications

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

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
		if errors.Is(err, gorm.ErrRecordNotFound) {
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
		if errors.Is(err, gorm.ErrRecordNotFound) {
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
			"updated_at":      gorm.Expr("now()"),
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

type Repository interface {
	Create(ctx context.Context, message *OutboxMessage) error
	FindByID(ctx context.Context, id int64) (*OutboxMessage, error)
	FindByDedupe(ctx context.Context, userID int64, templateKey, dedupeKey string) (*OutboxMessage, error)
	Update(ctx context.Context, message *OutboxMessage) error
	Due(ctx context.Context, now time.Time, limit int) ([]OutboxMessage, error)
	CountPending(ctx context.Context) (int64, error)
}
