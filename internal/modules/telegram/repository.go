package telegram

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// Repository is the persistence boundary for bot updates, conversation state,
// channels and scheduled posts.
type Repository interface {
	// RecordUpdate inserts an update id and reports whether it was new. A
	// duplicate delivery returns false so handlers stay idempotent.
	RecordUpdate(ctx context.Context, updateID int64, at time.Time) (bool, error)
	MarkUpdateProcessed(ctx context.Context, updateID int64, status string, at time.Time) error
	CountUnprocessedUpdates(ctx context.Context) (int64, error)

	FindState(ctx context.Context, telegramAccountID int64, stateKey string) (*ConversationState, error)
	SaveState(ctx context.Context, state *ConversationState) error
	ClearState(ctx context.Context, telegramAccountID int64, stateKey string) error
	PurgeExpiredStates(ctx context.Context, now time.Time) (int64, error)

	FindChannel(ctx context.Context, telegramChatID int64) (*Channel, error)
	FindChannelByKind(ctx context.Context, kind string) (*Channel, error)
	UpsertMember(ctx context.Context, member *ChannelMember) error
	FindMember(ctx context.Context, channelID, userID int64) (*ChannelMember, error)
	ListMembersByStatus(ctx context.Context, channelID int64, status string, limit int) ([]ChannelMember, error)
	UpdateMemberStatus(ctx context.Context, id int64, status string, at time.Time) error

	CreatePost(ctx context.Context, post *ChannelPost) error
	ListPosts(ctx context.Context, page, perPage int) ([]ChannelPost, int64, error)
	DuePosts(ctx context.Context, now time.Time, limit int) ([]ChannelPost, error)
	MarkPostSent(ctx context.Context, id int64, messageID int64, at time.Time) error
	MarkPostStatus(ctx context.Context, id int64, status string) error
	FindPost(ctx context.Context, id int64) (*ChannelPost, error)
}

// NewRepository builds the GORM-backed telegram repository.
func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

type repository struct {
	db *gorm.DB
}

// RecordUpdate inserts an update id. The unique constraint on update_id is the
// dedupe mechanism required by CONVENTIONS.md §8.
func (r *repository) RecordUpdate(ctx context.Context, updateID int64, at time.Time) (bool, error) {
	result := r.db.WithContext(ctx).Exec(`
		INSERT INTO telegram_updates (update_id, received_at, status, created_at, updated_at)
		VALUES (?, ?, ?, now(), now())
		ON CONFLICT (update_id) DO NOTHING`, updateID, at, UpdateReceived)
	if result.Error != nil {
		return false, fmt.Errorf("telegram: record update: %w", result.Error)
	}
	return result.RowsAffected > 0, nil
}

func (r *repository) MarkUpdateProcessed(ctx context.Context, updateID int64, status string, at time.Time) error {
	err := r.db.WithContext(ctx).Model(&Update{}).Where("update_id = ?", updateID).
		Updates(map[string]any{
			"status":       status,
			"processed_at": at,
			"updated_at":   gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("telegram: mark update processed: %w", err)
	}
	return nil
}

func (r *repository) CountUnprocessedUpdates(ctx context.Context) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Model(&Update{}).Where("status = ?", UpdateReceived).Count(&total).Error
	if err != nil {
		return 0, fmt.Errorf("telegram: count unprocessed updates: %w", err)
	}
	return total, nil
}

func (r *repository) FindState(ctx context.Context, telegramAccountID int64, stateKey string) (*ConversationState, error) {
	var state ConversationState
	err := r.db.WithContext(ctx).
		Where("telegram_account_id = ? AND state_key = ?", telegramAccountID, stateKey).
		Take(&state).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("conversation state not found")
	}
	if err != nil {
		return nil, fmt.Errorf("telegram: find conversation state: %w", err)
	}
	return &state, nil
}

func (r *repository) SaveState(ctx context.Context, state *ConversationState) error {
	err := r.db.WithContext(ctx).Exec(`
		INSERT INTO telegram_conversation_states
			(telegram_account_id, state_key, data, expires_at, created_at, updated_at)
		VALUES (?, ?, ?, ?, now(), now())
		ON CONFLICT (telegram_account_id, state_key) DO UPDATE
		SET data = EXCLUDED.data, expires_at = EXCLUDED.expires_at, updated_at = now()`,
		state.TelegramAccountID, state.StateKey, state.Data, state.ExpiresAt).Error
	if err != nil {
		return fmt.Errorf("telegram: save conversation state: %w", err)
	}
	return nil
}

func (r *repository) ClearState(ctx context.Context, telegramAccountID int64, stateKey string) error {
	err := r.db.WithContext(ctx).
		Where("telegram_account_id = ? AND state_key = ?", telegramAccountID, stateKey).
		Delete(&ConversationState{}).Error
	if err != nil {
		return fmt.Errorf("telegram: clear conversation state: %w", err)
	}
	return nil
}

func (r *repository) PurgeExpiredStates(ctx context.Context, now time.Time) (int64, error) {
	result := r.db.WithContext(ctx).Where("expires_at < ?", now).Delete(&ConversationState{})
	if result.Error != nil {
		return 0, fmt.Errorf("telegram: purge expired states: %w", result.Error)
	}
	return result.RowsAffected, nil
}

func (r *repository) FindChannel(ctx context.Context, telegramChatID int64) (*Channel, error) {
	var channel Channel
	err := r.db.WithContext(ctx).Where("telegram_chat_id = ?", telegramChatID).Take(&channel).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("channel not found")
	}
	if err != nil {
		return nil, fmt.Errorf("telegram: find channel: %w", err)
	}
	return &channel, nil
}

func (r *repository) FindChannelByKind(ctx context.Context, kind string) (*Channel, error) {
	var channel Channel
	err := r.db.WithContext(ctx).Where("kind = ?", kind).Order("id ASC").Take(&channel).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("channel not found")
	}
	if err != nil {
		return nil, fmt.Errorf("telegram: find channel by kind: %w", err)
	}
	return &channel, nil
}

func (r *repository) UpsertMember(ctx context.Context, member *ChannelMember) error {
	err := r.db.WithContext(ctx).Exec(`
		INSERT INTO telegram_channel_members
			(channel_id, user_id, status, joined_at, removed_at, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, now(), now())
		ON CONFLICT (channel_id, user_id) DO UPDATE
		SET status = EXCLUDED.status, joined_at = EXCLUDED.joined_at,
		    removed_at = EXCLUDED.removed_at, updated_at = now()`,
		member.ChannelID, member.UserID, member.Status, member.JoinedAt, member.RemovedAt).Error
	if err != nil {
		return fmt.Errorf("telegram: upsert channel member: %w", err)
	}
	return nil
}

func (r *repository) FindMember(ctx context.Context, channelID, userID int64) (*ChannelMember, error) {
	var member ChannelMember
	err := r.db.WithContext(ctx).
		Where("channel_id = ? AND user_id = ?", channelID, userID).Take(&member).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("channel member not found")
	}
	if err != nil {
		return nil, fmt.Errorf("telegram: find channel member: %w", err)
	}
	return &member, nil
}

func (r *repository) ListMembersByStatus(ctx context.Context, channelID int64, status string, limit int) ([]ChannelMember, error) {
	if limit <= 0 {
		limit = 100
	}
	var members []ChannelMember
	err := r.db.WithContext(ctx).
		Where("channel_id = ? AND status = ?", channelID, status).
		Order("id ASC").Limit(limit).Find(&members).Error
	if err != nil {
		return nil, fmt.Errorf("telegram: list channel members: %w", err)
	}
	return members, nil
}

func (r *repository) UpdateMemberStatus(ctx context.Context, id int64, status string, at time.Time) error {
	updates := map[string]any{"status": status, "updated_at": gorm.Expr("now()")}
	switch status {
	case MemberJoined:
		updates["joined_at"] = at
	case MemberRemoved:
		updates["removed_at"] = at
	}
	err := r.db.WithContext(ctx).Model(&ChannelMember{}).Where("id = ?", id).Updates(updates).Error
	if err != nil {
		return fmt.Errorf("telegram: update channel member: %w", err)
	}
	return nil
}

func (r *repository) CreatePost(ctx context.Context, post *ChannelPost) error {
	if err := r.db.WithContext(ctx).Create(post).Error; err != nil {
		return fmt.Errorf("telegram: create channel post: %w", err)
	}
	return nil
}

func (r *repository) ListPosts(ctx context.Context, page, perPage int) ([]ChannelPost, int64, error) {
	query := r.db.WithContext(ctx).Model(&ChannelPost{})
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("telegram: count channel posts: %w", err)
	}
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 20
	}
	var posts []ChannelPost
	err := query.Order("scheduled_at DESC").Offset((page - 1) * perPage).Limit(perPage).Find(&posts).Error
	if err != nil {
		return nil, 0, fmt.Errorf("telegram: list channel posts: %w", err)
	}
	return posts, total, nil
}

func (r *repository) DuePosts(ctx context.Context, now time.Time, limit int) ([]ChannelPost, error) {
	if limit <= 0 {
		limit = 20
	}
	var posts []ChannelPost
	err := r.db.WithContext(ctx).
		Where("status = ? AND scheduled_at <= ?", PostScheduled, now).
		Order("scheduled_at ASC").Limit(limit).Find(&posts).Error
	if err != nil {
		return nil, fmt.Errorf("telegram: list due channel posts: %w", err)
	}
	return posts, nil
}

func (r *repository) MarkPostSent(ctx context.Context, id int64, messageID int64, at time.Time) error {
	err := r.db.WithContext(ctx).Model(&ChannelPost{}).Where("id = ?", id).
		Updates(map[string]any{
			"status":              PostSent,
			"sent_at":             at,
			"telegram_message_id": messageID,
			"updated_at":          gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("telegram: mark post sent: %w", err)
	}
	return nil
}

func (r *repository) MarkPostStatus(ctx context.Context, id int64, status string) error {
	err := r.db.WithContext(ctx).Model(&ChannelPost{}).Where("id = ?", id).
		Updates(map[string]any{"status": status, "updated_at": gorm.Expr("now()")}).Error
	if err != nil {
		return fmt.Errorf("telegram: update post status: %w", err)
	}
	return nil
}

func (r *repository) FindPost(ctx context.Context, id int64) (*ChannelPost, error) {
	var post ChannelPost
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&post).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("channel post not found")
	}
	if err != nil {
		return nil, fmt.Errorf("telegram: find channel post: %w", err)
	}
	return &post, nil
}
