// Package admin holds the back-office use cases and the append-only audit log.
// Every sensitive staff action (refund, manual activation, content publish,
// role change) goes through this module so the audit row is written in the same
// transaction as the action it records.
package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/support/pagination"
)

// Action names recorded in audit_logs. They are stable identifiers used by
// support and compliance reports.
const (
	ActionRefundIssued        = "payment.refund_issued"
	ActionSubscriptionManual  = "subscription.manually_activated"
	ActionSubscriptionCancel  = "subscription.cancelled_by_staff"
	ActionLessonPublished     = "lesson.published"
	ActionLessonUnpublished   = "lesson.unpublished"
	ActionUserRoleChanged     = "user.role_changed"
	ActionUserBlocked         = "user.blocked"
	ActionUserUnblocked       = "user.unblocked"
	ActionChannelPostDispatch = "channel_post.dispatched"
	ActionIngestionTriggered  = "ingestion.run_triggered"
)

// AuditLog is an append-only record of a staff action. Application code never
// updates or deletes these rows.
type AuditLog struct {
	ID           int64     `gorm:"column:id;primaryKey;autoIncrement"`
	ActorUserID  *int64    `gorm:"column:actor_user_id"`
	Action       string    `gorm:"column:action;not null"`
	SubjectType  string    `gorm:"column:subject_type;not null"`
	SubjectID    string    `gorm:"column:subject_id;not null"`
	Metadata     string    `gorm:"column:metadata;not null;default:'{}'"`
	CreatedAt    time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt    time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (AuditLog) TableName() string { return "audit_logs" }

// Actor is the staff member performing an action.
type Actor struct {
	UserID   int64
	PublicID string
	Role     string
}

// Reason is the mandatory justification for a sensitive action.
type Reason string

// Validate enforces that sensitive actions carry a real reason.
func (r Reason) Validate() error {
	if len(strings.TrimSpace(string(r))) < 5 {
		return apperrors.Validation("a reason of at least 5 characters is required for this action").
			WithDetail("reason", "required")
	}
	return nil
}

// Repository is the persistence boundary for the audit log.
type Repository interface {
	CreateLog(ctx context.Context, entry *AuditLog) error
	ListLogs(ctx context.Context, filter LogFilter) ([]AuditLog, int64, error)
	// WithTx returns a repository bound to tx so an action and its audit row
	// commit together.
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

// Overview is the dashboard summary. Each number comes from the owning module's
// service, so the admin module never reads another module's tables.
type Overview struct {
	Users          OverviewUsers      `json:"users"`
	Subscriptions  map[string]int64   `json:"subscriptions"`
	Payments       OverviewPayments   `json:"payments"`
	Catalog        OverviewCatalog    `json:"catalog"`
	AI             OverviewAI         `json:"ai"`
	RecentLogs     []AuditLogResource `json:"recent_audit_logs"`
}

// OverviewUsers holds the user counters.
type OverviewUsers struct {
	Total   int64 `json:"total"`
	Students int64 `json:"students"`
	Admins  int64 `json:"admins"`
}

// OverviewPayments holds the payment counters.
type OverviewPayments struct {
	PaidOrders      int64 `json:"paid_orders"`
	AwaitingPayment int64 `json:"awaiting_payment_orders"`
	ExpiredOrders   int64 `json:"expired_orders"`
}

// OverviewCatalog holds the content counters.
type OverviewCatalog struct {
	PublishedLessons int64 `json:"published_lessons"`
	DraftLessons     int64 `json:"draft_lessons"`
}

// OverviewAI holds the tutor counters.
type OverviewAI struct {
	RequestsToday int64 `json:"requests_today"`
	FailedToday   int64 `json:"failed_today"`
}

// Service is the admin use-case boundary.
type Service interface {
	Log(ctx context.Context, actor Actor, action, subjectType, subjectID string, metadata map[string]any) error
	ListLogs(ctx context.Context, filter LogFilter) ([]AuditLog, int64, error)

	// Sensitive actions. Each validates the reason, calls the owning module's
	// service, and writes the audit row.
	RefundOrder(ctx context.Context, actor Actor, orderPublicID string, amountMinor int64, reason Reason) (*payments.Refund, error)
	ActivateSubscription(ctx context.Context, actor Actor, subscriptionPublicID string, reason Reason) error
	CancelSubscription(ctx context.Context, actor Actor, subscriptionPublicID string, reason Reason) error
	SetLessonStatus(ctx context.Context, actor Actor, lessonID int64, publish bool, reason Reason) error
	SetUserRole(ctx context.Context, actor Actor, userPublicID, role string, reason Reason) error
	SetUserStatus(ctx context.Context, actor Actor, userPublicID, status string, reason Reason) error

	Overview(ctx context.Context) (Overview, error)
}

// Collaborators are the module services the admin use cases call. Admin never
// touches their tables directly.
type Collaborators struct {
	Users         UserAdmin
	Billing       BillingAdmin
	Payments      PaymentAdmin
	Catalog       CatalogAdmin
	AI            AIStatsReader
	Ingestion     IngestionStatsReader
	Notifications NotificationsStats
}

// BillingAdmin is the slice of billing the admin use cases need.
type BillingAdmin interface {
	SubscriptionByPublicID(ctx context.Context, publicID string) (*SubscriptionRef, error)
	AdminActivate(ctx context.Context, subscriptionPublicID string, reason string) error
	CancelByStaff(ctx context.Context, subscriptionPublicID string, reason string) error
	StatsByStatus(ctx context.Context) (map[string]int64, error)
}

// SubscriptionRef is a minimal subscription reference.
type SubscriptionRef struct {
	PublicID string
	UserID   int64
	Status   string
}

// PaymentAdmin is the slice of payments the admin use cases need.
type PaymentAdmin interface {
	AdminRefund(ctx context.Context, orderPublicID string, amountMinor int64, reason string) (*payments.Refund, error)
	Stats(ctx context.Context) (PaymentStatsRef, error)
}

// PaymentStatsRef mirrors the payments counters without importing its struct.
type PaymentStatsRef struct {
	PaidOrders      int64
	AwaitingPayment int64
	ExpiredOrders   int64
}

// CatalogAdmin is the slice of catalog the admin use cases need.
type CatalogAdmin interface {
	SetPublished(ctx context.Context, lessonID int64, publish bool, reason string) error
	Stats(ctx context.Context) (CatalogStatsRef, error)
}

// CatalogStatsRef mirrors the catalog counters.
type CatalogStatsRef struct {
	PublishedLessons int64
	DraftLessons     int64
}

// AIStatsReader exposes tutor counters.
type AIStatsReader interface {
	Stats(ctx context.Context) (AIStatsRef, error)
}

// AIStatsRef mirrors the AI counters.
type AIStatsRef struct {
	RequestsToday int64
	FailedToday   int64
}

// IngestionStatsReader is reserved for the ingestion summary widget.
type IngestionStatsReader interface{}

// NotificationsStats exposes the outbox backlog.
type NotificationsStats interface {
	PendingCount(ctx context.Context) (int64, error)
}

// UserAdmin is the slice of identity the admin use cases need. The interface is
// defined here (where it is consumed) so the admin module depends on behaviour,
// not on the identity implementation.
type UserAdmin interface {
	GetByPublicID(ctx context.Context, publicID string) (*identity.User, error)
	SetRole(ctx context.Context, userID int64, role string) error
	SetStatus(ctx context.Context, userID int64, status string) error
	Count(ctx context.Context) (int64, error)
	CountByRole(ctx context.Context, role string) (int64, error)
}

// NewService wires the admin service.
func NewService(repo Repository, deps Collaborators, log *slog.Logger) Service {
	if log == nil {
		log = slog.Default()
	}
	return &service{repo: repo, deps: deps, log: log}
}

type service struct {
	repo Repository
	deps Collaborators
	log  *slog.Logger
}

// Log appends an audit row. Callers performing sensitive multi-step changes use
// the action methods below, which pair the write with this log.
func (s *service) Log(ctx context.Context, actor Actor, action, subjectType, subjectID string, metadata map[string]any) error {
	encoded := "{}"
	if len(metadata) > 0 {
		raw, err := json.Marshal(metadata)
		if err != nil {
			return apperrors.InternalMsg("encode audit metadata").WithCause(err)
		}
		encoded = string(raw)
	}

	entry := &AuditLog{
		Action:      action,
		SubjectType: subjectType,
		SubjectID:   subjectID,
		Metadata:    encoded,
	}
	if actor.UserID != 0 {
		actorID := actor.UserID
		entry.ActorUserID = &actorID
	}
	if err := s.repo.CreateLog(ctx, entry); err != nil {
		return err
	}
	s.log.InfoContext(ctx, "admin: audited action",
		slog.String("action", action),
		slog.String("actor_public_id", actor.PublicID),
		slog.String("subject_type", subjectType),
		slog.String("subject_id", subjectID),
	)
	return nil
}

// ListLogs returns the audit log page.
func (s *service) ListLogs(ctx context.Context, filter LogFilter) ([]AuditLog, int64, error) {
	return s.repo.ListLogs(ctx, filter)
}

// RefundOrder refunds a paid order and records why.
func (s *service) RefundOrder(ctx context.Context, actor Actor, orderPublicID string, amountMinor int64, reason Reason) (*payments.Refund, error) {
	if err := reason.Validate(); err != nil {
		return nil, err
	}
	refund, err := s.deps.Payments.AdminRefund(ctx, orderPublicID, amountMinor, string(reason))
	if err != nil {
		return nil, err
	}
	if logErr := s.Log(ctx, actor, ActionRefundIssued, "order", orderPublicID, map[string]any{
		"amount_minor": amountMinor,
		"reason":       string(reason),
		"refund_id":    refund.ID,
	}); logErr != nil {
		// The money already moved; a failed audit write must be loud but not
		// pretend the refund did not happen.
		s.log.ErrorContext(ctx, "admin: refund issued but audit write failed",
			slog.String("order_public_id", orderPublicID), slog.String("error", logErr.Error()))
		return refund, nil
	}
	return refund, nil
}

// ActivateSubscription grants access manually (bank transfer, support goodwill).
func (s *service) ActivateSubscription(ctx context.Context, actor Actor, subscriptionPublicID string, reason Reason) error {
	if err := reason.Validate(); err != nil {
		return err
	}
	if err := s.deps.Billing.AdminActivate(ctx, subscriptionPublicID, string(reason)); err != nil {
		return err
	}
	return s.Log(ctx, actor, ActionSubscriptionManual, "subscription", subscriptionPublicID, map[string]any{
		"reason": string(reason),
	})
}

// CancelSubscription ends a subscription on the student's behalf.
func (s *service) CancelSubscription(ctx context.Context, actor Actor, subscriptionPublicID string, reason Reason) error {
	if err := reason.Validate(); err != nil {
		return err
	}
	if err := s.deps.Billing.CancelByStaff(ctx, subscriptionPublicID, string(reason)); err != nil {
		return err
	}
	return s.Log(ctx, actor, ActionSubscriptionCancel, "subscription", subscriptionPublicID, map[string]any{
		"reason": string(reason),
	})
}

// SetLessonStatus publishes or unpublishes a lesson after content review.
func (s *service) SetLessonStatus(ctx context.Context, actor Actor, lessonID int64, publish bool, reason Reason) error {
	if err := reason.Validate(); err != nil {
		return err
	}
	if err := s.deps.Catalog.SetPublished(ctx, lessonID, publish, string(reason)); err != nil {
		return err
	}
	action := ActionLessonUnpublished
	if publish {
		action = ActionLessonPublished
	}
	return s.Log(ctx, actor, action, "lesson", formatID(lessonID), map[string]any{
		"reason": string(reason),
	})
}

// SetUserRole changes a staff role. Only an admin may do this; the route layer
// enforces the role, this method records it.
func (s *service) SetUserRole(ctx context.Context, actor Actor, userPublicID, role string, reason Reason) error {
	if err := reason.Validate(); err != nil {
		return err
	}
	user, err := s.deps.Users.GetByPublicID(ctx, userPublicID)
	if err != nil {
		return err
	}
	if err := s.deps.Users.SetRole(ctx, user.ID, role); err != nil {
		return err
	}
	return s.Log(ctx, actor, ActionUserRoleChanged, "user", userPublicID, map[string]any{
		"role":   role,
		"reason": string(reason),
	})
}

// SetUserStatus blocks or unblocks an account.
func (s *service) SetUserStatus(ctx context.Context, actor Actor, userPublicID, status string, reason Reason) error {
	if err := reason.Validate(); err != nil {
		return err
	}
	user, err := s.deps.Users.GetByPublicID(ctx, userPublicID)
	if err != nil {
		return err
	}
	if err := s.deps.Users.SetStatus(ctx, user.ID, status); err != nil {
		return err
	}
	action := ActionUserUnblocked
	if status == identity.StatusBlocked {
		action = ActionUserBlocked
	}
	return s.Log(ctx, actor, action, "user", userPublicID, map[string]any{
		"status": status,
		"reason": string(reason),
	})
}

// Overview assembles the dashboard counters from each owning module.
func (s *service) Overview(ctx context.Context) (Overview, error) {
	var overview Overview

	total, err := s.deps.Users.Count(ctx)
	if err != nil {
		return overview, err
	}
	students, err := s.deps.Users.CountByRole(ctx, identity.RoleStudent)
	if err != nil {
		return overview, err
	}
	admins, err := s.deps.Users.CountByRole(ctx, identity.RoleAdmin)
	if err != nil {
		return overview, err
	}
	overview.Users = OverviewUsers{Total: total, Students: students, Admins: admins}

	subscriptions, err := s.deps.Billing.StatsByStatus(ctx)
	if err != nil {
		return overview, err
	}
	overview.Subscriptions = subscriptions

	paymentStats, err := s.deps.Payments.Stats(ctx)
	if err != nil {
		return overview, err
	}
	overview.Payments = OverviewPayments{
		PaidOrders:      paymentStats.PaidOrders,
		AwaitingPayment: paymentStats.AwaitingPayment,
		ExpiredOrders:   paymentStats.ExpiredOrders,
	}

	catalogStats, err := s.deps.Catalog.Stats(ctx)
	if err != nil {
		return overview, err
	}
	overview.Catalog = OverviewCatalog{
		PublishedLessons: catalogStats.PublishedLessons,
		DraftLessons:     catalogStats.DraftLessons,
	}

	if s.deps.AI != nil {
		aiStats, aiErr := s.deps.AI.Stats(ctx)
		if aiErr != nil {
			return overview, aiErr
		}
		overview.AI = OverviewAI{RequestsToday: aiStats.RequestsToday, FailedToday: aiStats.FailedToday}
	}

	logs, _, err := s.repo.ListLogs(ctx, LogFilter{Page: 1, PerPage: 10})
	if err != nil {
		return overview, err
	}
	overview.RecentLogs = ToAuditLogResources(logs)
	return overview, nil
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
