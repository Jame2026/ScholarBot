package telegram

import "time"

// Update status values mirror the telegram_updates.status check constraint.
const (
	UpdateReceived  = "received"
	UpdateProcessed = "processed"
	UpdateFailed    = "failed"
	UpdateIgnored   = "ignored"
)

// Channel kinds mirror the telegram_channels.kind check constraint.
const (
	KindBroadcast        = "broadcast"
	KindSubscribersOnly  = "subscribers_only"
)

// Member status values mirror telegram_channel_members.status.
const (
	MemberInvited = "invited"
	MemberJoined  = "member"
	MemberRemoved = "removed"
)

// Post status values mirror the channel_posts.status check constraint.
const (
	PostScheduled = "scheduled"
	PostSent      = "sent"
	PostFailed    = "failed"
	PostCanceled  = "canceled"
)

// Conversation states used by multi-step flows.
const (
	StateOnboardingGrade   = "onboarding.grade"
	StateOnboardingSubject = "onboarding.subject"
	StateCheckoutPlan      = "checkout.plan"
	StateChooseSubject     = "lessons.subject"
)

// Telegram message limits.
const (
	MaxMessageLength = 4096
)

// Update is a deduplicated Telegram update.
type Update struct {
	ID          int64      `gorm:"column:id;primaryKey;autoIncrement"`
	UpdateID    int64      `gorm:"column:update_id;not null;uniqueIndex"`
	ReceivedAt  time.Time  `gorm:"column:received_at;not null;default:now()"`
	ProcessedAt *time.Time `gorm:"column:processed_at"`
	Status      string     `gorm:"column:status;not null;default:received"`
	CreatedAt   time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt   time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Update) TableName() string { return "telegram_updates" }

// ConversationState is a durable multi-step flow state. State never lives in
// memory, so a bot restart cannot lose an in-progress checkout.
type ConversationState struct {
	ID                int64     `gorm:"column:id;primaryKey;autoIncrement"`
	TelegramAccountID int64     `gorm:"column:telegram_account_id;not null"`
	StateKey          string    `gorm:"column:state_key;not null"`
	Data              string    `gorm:"column:data;not null;default:'{}'"`
	ExpiresAt         time.Time `gorm:"column:expires_at;not null"`
	CreatedAt         time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt         time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (ConversationState) TableName() string { return "telegram_conversation_states" }

// Channel is a Telegram broadcast or subscribers-only channel.
type Channel struct {
	ID                  int64     `gorm:"column:id;primaryKey;autoIncrement"`
	TelegramChatID      int64     `gorm:"column:telegram_chat_id;not null;uniqueIndex"`
	Kind                string    `gorm:"column:kind;not null"`
	Title               string    `gorm:"column:title;not null"`
	RequiredEntitlement *string   `gorm:"column:required_entitlement"`
	InviteLink          *string   `gorm:"column:invite_link"`
	CreatedAt           time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt           time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Channel) TableName() string { return "telegram_channels" }

// ChannelMember tracks membership of a subscribers-only channel.
type ChannelMember struct {
	ID        int64      `gorm:"column:id;primaryKey;autoIncrement"`
	ChannelID int64      `gorm:"column:channel_id;not null"`
	UserID    int64      `gorm:"column:user_id;not null"`
	Status    string     `gorm:"column:status;not null;default:invited"`
	JoinedAt  *time.Time `gorm:"column:joined_at"`
	RemovedAt *time.Time `gorm:"column:removed_at"`
	CreatedAt time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (ChannelMember) TableName() string { return "telegram_channel_members" }

// ChannelPost is a scheduled broadcast post.
type ChannelPost struct {
	ID                int64      `gorm:"column:id;primaryKey;autoIncrement"`
	ChannelID         int64      `gorm:"column:channel_id;not null"`
	Kind              string     `gorm:"column:kind;not null"`
	BodyKm            string     `gorm:"column:body_km;not null"`
	ScheduledAt       time.Time  `gorm:"column:scheduled_at;not null"`
	SentAt            *time.Time `gorm:"column:sent_at"`
	TelegramMessageID *int64     `gorm:"column:telegram_message_id"`
	Status            string     `gorm:"column:status;not null;default:scheduled"`
	CreatedAt         time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt         time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (ChannelPost) TableName() string { return "channel_posts" }
