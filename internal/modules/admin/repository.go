package admin

import (
	"context"
	"fmt"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/support/pagination"
)

// Repository is the persistence boundary for the audit log.
type Repository interface {
	CreateLog(ctx context.Context, entry *AuditLog) error
	ListLogs(ctx context.Context, filter LogFilter) ([]AuditLog, int64, error)
	// WithTx returns a repository bound to tx so an action and its audit row commit
	// together.
	WithTx(tx *gorm.DB) Repository
}

// LogFilter narrows the audit log listing.
type LogFilter struct {
	Action      string
	SubjectType string
	SubjectID   string
	ActorUserID *int64
	Page        int
	PerPage     int
}

// NewRepository builds the GORM-backed audit repository.
func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

type repository struct {
	db *gorm.DB
}

// WithTx returns a repository bound to tx.
func (r *repository) WithTx(tx *gorm.DB) Repository {
	if tx == nil {
		return r
	}
	return &repository{db: tx}
}

func (r *repository) CreateLog(ctx context.Context, entry *AuditLog) error {
	if err := r.db.WithContext(ctx).Create(entry).Error; err != nil {
		return fmt.Errorf("admin: create audit log: %w", err)
	}
	return nil
}

func (r *repository) ListLogs(ctx context.Context, filter LogFilter) ([]AuditLog, int64, error) {
	query := r.db.WithContext(ctx).Model(&AuditLog{})
	if filter.Action != "" {
		query = query.Where("action = ?", filter.Action)
	}
	if filter.SubjectType != "" {
		query = query.Where("subject_type = ?", filter.SubjectType)
	}
	if filter.SubjectID != "" {
		query = query.Where("subject_id = ?", filter.SubjectID)
	}
	if filter.ActorUserID != nil {
		query = query.Where("actor_user_id = ?", *filter.ActorUserID)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("admin: count audit logs: %w", err)
	}

	params := pagination.New(filter.Page, filter.PerPage)
	var logs []AuditLog
	err := query.Order("id DESC").Offset(params.Offset()).Limit(params.Limit()).Find(&logs).Error
	if err != nil {
		return nil, 0, fmt.Errorf("admin: list audit logs: %w", err)
	}
	return logs, total, nil
}
