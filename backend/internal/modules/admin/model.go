package admin

import "time"

// AuditLog is an append-only record of a staff action.
//
// `audit_logs` is never updated or deleted by application code: it is the
// evidence trail for refunds, manual activations, role changes and content
// publishing (CONVENTIONS.md §4).
type AuditLog struct {
	ID          int64     `gorm:"column:id;primaryKey;autoIncrement"`
	ActorUserID *int64    `gorm:"column:actor_user_id"`
	Action      string    `gorm:"column:action;not null"`
	SubjectType string    `gorm:"column:subject_type;not null"`
	SubjectID   string    `gorm:"column:subject_id;not null"`
	Metadata    string    `gorm:"column:metadata;not null;default:'{}'"`
	CreatedAt   time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt   time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (AuditLog) TableName() string { return "audit_logs" }
