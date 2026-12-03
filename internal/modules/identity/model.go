package identity

import "time"

// Role values mirror the users.role check constraint.
const (
	RoleStudent = "student"
	RoleAdmin   = "admin"
	RoleSupport = "support"
)

// Status values mirror the users.status check constraint.
const (
	StatusActive  = "active"
	StatusBlocked = "blocked"
)

// Locale values mirror the users.locale check constraint.
const (
	LocaleKhmer   = "km"
	LocaleEnglish = "en"
)

// User is a person using ScholarBot. The bigint ID never leaves the backend;
// PublicID is the ULID returned by the API.
type User struct {
	ID         int64      `gorm:"column:id;primaryKey;autoIncrement"`
	PublicID   string     `gorm:"column:public_id;not null;uniqueIndex"`
	DisplayName string    `gorm:"column:display_name;not null;default:''"`
	Role       string     `gorm:"column:role;not null;default:student"`
	GradeID    *int64     `gorm:"column:grade_id"`
	Locale     string     `gorm:"column:locale;not null;default:km"`
	Status     string     `gorm:"column:status;not null;default:active"`
	LastSeenAt *time.Time `gorm:"column:last_seen_at"`
	CreatedAt  time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt  time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name so a struct rename cannot silently change it.
func (User) TableName() string { return "users" }

// IsAdmin reports whether the user may use the staff dashboard.
func (u *User) IsAdmin() bool { return u.Role == RoleAdmin || u.Role == RoleSupport }

// CanManagePayments reports whether the user may refund or activate manually.
func (u *User) CanManagePayments() bool { return u.Role == RoleAdmin }

// TelegramAccount links a Telegram identity to a user. telegram_user_id is
// unique so a Telegram account can never be linked to two users.
type TelegramAccount struct {
	ID             int64      `gorm:"column:id;primaryKey;autoIncrement"`
	UserID         int64      `gorm:"column:user_id;not null;uniqueIndex"`
	TelegramUserID int64      `gorm:"column:telegram_user_id;not null;uniqueIndex"`
	Username       *string    `gorm:"column:username"`
	ChatID         int64      `gorm:"column:chat_id;not null"`
	LanguageCode   string     `gorm:"column:language_code;not null;default:''"`
	IsBlocked      bool       `gorm:"column:is_blocked;not null;default:false"`
	LinkedAt       time.Time  `gorm:"column:linked_at;not null;default:now()"`
	CreatedAt      time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (TelegramAccount) TableName() string { return "telegram_accounts" }

// AuthToken is a hashed bearer token used by API and admin sessions. The raw
// token is returned to the client once and never stored.
type AuthToken struct {
	ID        int64     `gorm:"column:id;primaryKey;autoIncrement"`
	UserID    int64     `gorm:"column:user_id;not null;index"`
	TokenHash string    `gorm:"column:token_hash;not null;uniqueIndex"`
	ExpiresAt time.Time `gorm:"column:expires_at;not null;index"`
	CreatedAt time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (AuthToken) TableName() string { return "auth_tokens" }

// Expired reports whether the token is past its expiry at the given time.
func (t *AuthToken) Expired(now time.Time) bool { return !now.Before(t.ExpiresAt) }
