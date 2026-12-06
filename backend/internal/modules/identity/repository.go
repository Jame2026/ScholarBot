package identity

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// UserFilter narrows an admin user list.
type UserFilter struct {
	Search  string
	Role    string
	Status  string
	GradeID *int64
	Page    int
	PerPage int
}

// UserRepository is the persistence boundary for users and their Telegram
// links. Repositories translate driver errors into apperrors; they contain no
// business rules.
type UserRepository interface {
	FindByID(ctx context.Context, id int64) (*User, error)
	FindByPublicID(ctx context.Context, publicID string) (*User, error)
	FindByTelegramUserID(ctx context.Context, telegramUserID int64) (*User, error)
	// Create inserts the user and grants roles in one transaction.
	Create(ctx context.Context, user *User, roles ...string) error
	Update(ctx context.Context, user *User) error
	TouchLastSeen(ctx context.Context, id int64, at time.Time) error
	List(ctx context.Context, filter UserFilter) ([]User, int64, error)
	Count(ctx context.Context) (int64, error)
}

// TelegramAccountRepository is the persistence boundary for Telegram links.
type TelegramAccountRepository interface {
	FindByUserID(ctx context.Context, userID int64) (*TelegramAccount, error)
	FindByTelegramUserID(ctx context.Context, telegramUserID int64) (*TelegramAccount, error)
	Create(ctx context.Context, account *TelegramAccount) error
	Update(ctx context.Context, account *TelegramAccount) error
	MarkBlocked(ctx context.Context, id int64, blocked bool) error
	ListByUserIDs(ctx context.Context, userIDs []int64) (map[int64]TelegramAccount, error)
}

// TokenRepository is the persistence boundary for bearer/session tokens.
type TokenRepository interface {
	Create(ctx context.Context, token *AuthToken) error
	FindByHash(ctx context.Context, hash string) (*AuthToken, error)
	DeleteByHash(ctx context.Context, hash string) error
	DeleteExpired(ctx context.Context, before time.Time) (int64, error)
	DeleteForUser(ctx context.Context, userID int64) error
}

// NewUserRepository builds the GORM-backed user repository.
func NewUserRepository(db *gorm.DB) UserRepository { return &userRepository{db: db} }

type userRepository struct {
	db *gorm.DB
}

func (r *userRepository) FindByID(ctx context.Context, id int64) (*User, error) {
	var user User
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("user not found")
	}
	if err != nil {
		return nil, fmt.Errorf("identity: find user %d: %w", id, err)
	}
	return &user, nil
}

func (r *userRepository) FindByPublicID(ctx context.Context, publicID string) (*User, error) {
	var user User
	err := r.db.WithContext(ctx).Where("public_id = ?", publicID).Take(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("user not found")
	}
	if err != nil {
		return nil, fmt.Errorf("identity: find user by public id: %w", err)
	}
	return &user, nil
}

func (r *userRepository) FindByTelegramUserID(ctx context.Context, telegramUserID int64) (*User, error) {
	var user User
	err := r.db.WithContext(ctx).
		Joins("JOIN telegram_accounts ta ON ta.user_id = users.id").
		Where("ta.telegram_user_id = ?", telegramUserID).
		Take(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("user not found")
	}
	if err != nil {
		return nil, fmt.Errorf("identity: find user by telegram id: %w", err)
	}
	return &user, nil
}

func (r *userRepository) Create(ctx context.Context, user *User, roles ...string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(user).Error; err != nil {
			return fmt.Errorf("identity: create user: %w", err)
		}
		for _, role := range roles {
			if _, err := grantRole(tx, user.ID, role, nil); err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *userRepository) Update(ctx context.Context, user *User) error {
	err := r.db.WithContext(ctx).Model(&User{}).Where("id = ?", user.ID).
		Updates(map[string]any{
			"display_name": user.DisplayName,
			"grade_id":     user.GradeID,
			"locale":       user.Locale,
			"status":       user.Status,
			"updated_at":   gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("identity: update user %d: %w", user.ID, err)
	}
	return nil
}

func (r *userRepository) TouchLastSeen(ctx context.Context, id int64, at time.Time) error {
	err := r.db.WithContext(ctx).Model(&User{}).Where("id = ?", id).
		Updates(map[string]any{"last_seen_at": at, "updated_at": at}).Error
	if err != nil {
		return fmt.Errorf("identity: touch last seen %d: %w", id, err)
	}
	return nil
}

func (r *userRepository) List(ctx context.Context, filter UserFilter) ([]User, int64, error) {
	query := r.db.WithContext(ctx).Model(&User{})
	if filter.Search != "" {
		like := "%" + filter.Search + "%"
		query = query.Where("display_name ILIKE ? OR public_id = ?", like, filter.Search)
	}
	if filter.Role != "" {
		query = query.Where(`EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
			WHERE ur.user_id = users.id AND r.code = ? AND (ur.expires_at IS NULL OR ur.expires_at > now()))`, filter.Role)
	}
	if filter.Status != "" {
		query = query.Where("status = ?", filter.Status)
	}
	if filter.GradeID != nil {
		query = query.Where("grade_id = ?", *filter.GradeID)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("identity: count users: %w", err)
	}

	page, perPage := filter.Page, filter.PerPage
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 20
	}

	var users []User
	err := query.Order("id DESC").Offset((page - 1) * perPage).Limit(perPage).Find(&users).Error
	if err != nil {
		return nil, 0, fmt.Errorf("identity: list users: %w", err)
	}
	return users, total, nil
}

func (r *userRepository) Count(ctx context.Context) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).Model(&User{}).Count(&total).Error; err != nil {
		return 0, fmt.Errorf("identity: count users: %w", err)
	}
	return total, nil
}

// NewTelegramAccountRepository builds the GORM-backed Telegram repository.
func NewTelegramAccountRepository(db *gorm.DB) TelegramAccountRepository {
	return &telegramAccountRepository{db: db}
}

type telegramAccountRepository struct {
	db *gorm.DB
}

func (r *telegramAccountRepository) FindByUserID(ctx context.Context, userID int64) (*TelegramAccount, error) {
	var account TelegramAccount
	err := r.db.WithContext(ctx).Where("user_id = ?", userID).Take(&account).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("telegram account not found")
	}
	if err != nil {
		return nil, fmt.Errorf("identity: find telegram account by user: %w", err)
	}
	return &account, nil
}

func (r *telegramAccountRepository) FindByTelegramUserID(ctx context.Context, telegramUserID int64) (*TelegramAccount, error) {
	var account TelegramAccount
	err := r.db.WithContext(ctx).Where("telegram_user_id = ?", telegramUserID).Take(&account).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("telegram account not found")
	}
	if err != nil {
		return nil, fmt.Errorf("identity: find telegram account: %w", err)
	}
	return &account, nil
}

func (r *telegramAccountRepository) Create(ctx context.Context, account *TelegramAccount) error {
	if err := r.db.WithContext(ctx).Create(account).Error; err != nil {
		return fmt.Errorf("identity: create telegram account: %w", err)
	}
	return nil
}

func (r *telegramAccountRepository) Update(ctx context.Context, account *TelegramAccount) error {
	err := r.db.WithContext(ctx).Model(&TelegramAccount{}).Where("id = ?", account.ID).
		Updates(map[string]any{
			"username":      account.Username,
			"chat_id":       account.ChatID,
			"language_code": account.LanguageCode,
			"is_blocked":    account.IsBlocked,
			"updated_at":    gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("identity: update telegram account %d: %w", account.ID, err)
	}
	return nil
}

func (r *telegramAccountRepository) MarkBlocked(ctx context.Context, id int64, blocked bool) error {
	err := r.db.WithContext(ctx).Model(&TelegramAccount{}).Where("id = ?", id).
		Updates(map[string]any{"is_blocked": blocked, "updated_at": gorm.Expr("now()")}).Error
	if err != nil {
		return fmt.Errorf("identity: mark telegram account blocked: %w", err)
	}
	return nil
}

func (r *telegramAccountRepository) ListByUserIDs(ctx context.Context, userIDs []int64) (map[int64]TelegramAccount, error) {
	if len(userIDs) == 0 {
		return map[int64]TelegramAccount{}, nil
	}
	var accounts []TelegramAccount
	if err := r.db.WithContext(ctx).Where("user_id IN ?", userIDs).Find(&accounts).Error; err != nil {
		return nil, fmt.Errorf("identity: list telegram accounts: %w", err)
	}
	out := make(map[int64]TelegramAccount, len(accounts))
	for _, account := range accounts {
		out[account.UserID] = account
	}
	return out, nil
}

// NewTokenRepository builds the GORM-backed token repository.
func NewTokenRepository(db *gorm.DB) TokenRepository { return &tokenRepository{db: db} }

type tokenRepository struct {
	db *gorm.DB
}

func (r *tokenRepository) Create(ctx context.Context, token *AuthToken) error {
	if err := r.db.WithContext(ctx).Create(token).Error; err != nil {
		return fmt.Errorf("identity: create auth token: %w", err)
	}
	return nil
}

func (r *tokenRepository) FindByHash(ctx context.Context, hash string) (*AuthToken, error) {
	var token AuthToken
	err := r.db.WithContext(ctx).Where("token_hash = ?", hash).Take(&token).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.Unauthorized("invalid or expired session")
	}
	if err != nil {
		return nil, fmt.Errorf("identity: find auth token: %w", err)
	}
	return &token, nil
}

func (r *tokenRepository) DeleteByHash(ctx context.Context, hash string) error {
	if err := r.db.WithContext(ctx).Where("token_hash = ?", hash).Delete(&AuthToken{}).Error; err != nil {
		return fmt.Errorf("identity: delete auth token: %w", err)
	}
	return nil
}

func (r *tokenRepository) DeleteExpired(ctx context.Context, before time.Time) (int64, error) {
	result := r.db.WithContext(ctx).Where("expires_at < ?", before).Delete(&AuthToken{})
	if result.Error != nil {
		return 0, fmt.Errorf("identity: delete expired tokens: %w", result.Error)
	}
	return result.RowsAffected, nil
}

func (r *tokenRepository) DeleteForUser(ctx context.Context, userID int64) error {
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Delete(&AuthToken{}).Error; err != nil {
		return fmt.Errorf("identity: delete user tokens: %w", err)
	}
	return nil
}
