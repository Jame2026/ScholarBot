package notifications

import "time"

// Outbox status values mirror the notifications_outbox.status check constraint.
const (
	StatusPending  = "pending"
	StatusSending  = "sending"
	StatusSent     = "sent"
	StatusFailed   = "failed"
	// StatusBlocked means the student blocked the bot; sending must stop.
	StatusBlocked = "blocked"
)

// MaxAttempts bounds retries before an outbox row is marked failed.
const MaxAttempts = 5

// OutboxMessage is one queued outbound notification. Outbound sends go through
// the outbox so retries, backoff and rate limiting are applied consistently.
type OutboxMessage struct {
	ID            int64     `gorm:"column:id;primaryKey;autoIncrement"`
	UserID        int64     `gorm:"column:user_id;not null"`
	Channel       string    `gorm:"column:channel;not null;default:telegram"`
	TemplateKey   string    `gorm:"column:template_key;not null"`
	Payload       string    `gorm:"column:payload;not null;default:'{}'"`
	Status        string    `gorm:"column:status;not null;default:pending"`
	Attempts      int       `gorm:"column:attempts;not null;default:0"`
	NextAttemptAt time.Time `gorm:"column:next_attempt_at;not null;default:now()"`
	CreatedAt     time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt     time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (OutboxMessage) TableName() string { return "notifications_outbox" }

// CanRetry reports whether the message may be attempted again.
func (m *OutboxMessage) CanRetry() bool {
	return m.Attempts < MaxAttempts && m.Status != StatusBlocked && m.Status != StatusSent
}

// Backoff returns the delay before the next attempt using exponential backoff
// capped at one hour.
func Backoff(attempt int) time.Duration {
	if attempt < 1 {
		return time.Second
	}
	delay := time.Duration(1<<uint(attempt)) * time.Second
	if delay > time.Hour {
		return time.Hour
	}
	return delay
}
