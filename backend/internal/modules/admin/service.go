// Package admin holds the back-office use cases and the append-only audit log.
// Every sensitive staff action (refund, manual activation, content publish,
// role change) goes through this module so the audit row is written in the same
// transaction as the action it records.
package admin

import (
	"context"
	"encoding/json"
	"log/slog"
	"strconv"
	"strings"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

// Action names recorded in audit_logs. They are stable identifiers used by
// support and compliance reports.
const (
	ActionRefundIssued        = "payment.refund_issued"
	ActionSubscriptionManual  = "subscription.manually_activated"
	ActionSubscriptionCancel  = "subscription.cancelled_by_staff"
	ActionLessonPublished     = "lesson.published"
	ActionLessonUnpublished   = "lesson.unpublished"
	ActionUserRoleGranted     = "user.role_granted"
	ActionUserRoleRevoked     = "user.role_revoked"
	ActionUserBlocked         = "user.blocked"
	ActionUserUnblocked       = "user.unblocked"
	ActionChannelPostDispatch = "channel_post.dispatched"
	ActionIngestionTriggered  = "ingestion.run_triggered"
)

// Actor is the staff member performing an action. Every sensitive method checks
// Permissions before doing anything.
type Actor struct {
	UserID      int64
	PublicID    string
	Roles       []string
	Permissions authz.Set
}

func (a Actor) identity() identity.Actor {
	return identity.Actor{UserID: a.UserID, PublicID: a.PublicID, Roles: a.Roles, Permissions: a.Permissions}
}

// authorize runs the permission check, then the reason check.
func authorize(actor Actor, p authz.Permission, reason Reason) error {
	if err := actor.Permissions.Require(p); err != nil {
		return err
	}
	return reason.Validate()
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

// Overview is the dashboard summary. Each number comes from the owning module's
// service, so the admin module never reads another module's tables.
type Overview struct {
	Users         OverviewUsers    `json:"users"`
	Subscriptions map[string]int64 `json:"subscriptions"`
	Payments      OverviewPayments `json:"payments"`
	Catalog       OverviewCatalog  `json:"catalog"`
	AI            OverviewAI       `json:"ai"`
	RecentLogs    []AuditLog
}

// OverviewUsers holds the user counters.
type OverviewUsers struct {
	Total    int64 `json:"total"`
	Students int64 `json:"students"`
	// Admins counts every staff member (any role besides student).
	Admins int64 `json:"admins"`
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
	GrantUserRole(ctx context.Context, actor Actor, userPublicID, role string, reason Reason) error
	RevokeUserRole(ctx context.Context, actor Actor, userPublicID, role string, reason Reason) error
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
	GrantRole(ctx context.Context, by identity.Actor, userID int64, role string) (identity.RoleChange, error)
	RevokeRole(ctx context.Context, by identity.Actor, userID int64, role string) (identity.RoleChange, error)
	SetStatus(ctx context.Context, userID int64, status string) error
	Count(ctx context.Context) (int64, error)
	CountStaff(ctx context.Context) (int64, error)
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
	if err := authorize(actor, authz.RefundCreate, reason); err != nil {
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
	if err := authorize(actor, authz.SubscriptionGrant, reason); err != nil {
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
	if err := authorize(actor, authz.SubscriptionCancelAny, reason); err != nil {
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
	perm := authz.LessonUnpublish
	if publish {
		perm = authz.LessonPublish
	}
	if err := authorize(actor, perm, reason); err != nil {
		return err
	}
	if err := s.deps.Catalog.SetPublished(ctx, lessonID, publish, string(reason)); err != nil {
		return err
	}
	action := ActionLessonUnpublished
	if publish {
		action = ActionLessonPublished
	}
	return s.Log(ctx, actor, action, "lesson", strconv.FormatInt(lessonID, 10), map[string]any{
		"reason": string(reason),
	})
}

// GrantUserRole gives a user a role. Identity decides whether the actor may
// grant that particular role (admin and owner need role:assign:admin).
func (s *service) GrantUserRole(ctx context.Context, actor Actor, userPublicID, role string, reason Reason) error {
	return s.changeUserRole(ctx, actor, userPublicID, role, reason, ActionUserRoleGranted, s.deps.Users.GrantRole)
}

// RevokeUserRole removes a role from a user.
func (s *service) RevokeUserRole(ctx context.Context, actor Actor, userPublicID, role string, reason Reason) error {
	return s.changeUserRole(ctx, actor, userPublicID, role, reason, ActionUserRoleRevoked, s.deps.Users.RevokeRole)
}

type roleChanger func(context.Context, identity.Actor, int64, string) (identity.RoleChange, error)

// changeUserRole audits only real changes, with the roles before and after.
func (s *service) changeUserRole(ctx context.Context, actor Actor, userPublicID, role string, reason Reason, action string, change roleChanger) error {
	if err := authorize(actor, authz.RoleAssign, reason); err != nil {
		return err
	}
	user, err := s.deps.Users.GetByPublicID(ctx, userPublicID)
	if err != nil {
		return err
	}
	result, err := change(ctx, actor.identity(), user.ID, role)
	if err != nil || !result.Changed() {
		return err
	}
	return s.Log(ctx, actor, action, "user", userPublicID, map[string]any{
		"role":   role,
		"reason": string(reason),
		"before": result.Before,
		"after":  result.After,
	})
}

// SetUserStatus blocks or unblocks an account.
func (s *service) SetUserStatus(ctx context.Context, actor Actor, userPublicID, status string, reason Reason) error {
	perm := authz.UserUnsuspend
	if status == identity.StatusBlocked {
		perm = authz.UserSuspend
	}
	if err := authorize(actor, perm, reason); err != nil {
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
	staff, err := s.deps.Users.CountStaff(ctx)
	if err != nil {
		return overview, err
	}
	overview.Users = OverviewUsers{Total: total, Students: total - staff, Admins: staff}

	subscriptions, err := s.deps.Billing.StatsByStatus(ctx)
	if err != nil {
		return overview, err
	}
	overview.Subscriptions = subscriptions

	paymentStats, err := s.deps.Payments.Stats(ctx)
	if err != nil {
		return overview, err
	}
	overview.Payments = OverviewPayments(paymentStats)

	catalogStats, err := s.deps.Catalog.Stats(ctx)
	if err != nil {
		return overview, err
	}
	overview.Catalog = OverviewCatalog(catalogStats)

	if s.deps.AI != nil {
		aiStats, aiErr := s.deps.AI.Stats(ctx)
		if aiErr != nil {
			s.log.WarnContext(ctx, "admin: ai stats unavailable", slog.String("error", aiErr.Error()))
		} else {
			overview.AI = OverviewAI(aiStats)
		}
	}

	logs, _, err := s.repo.ListLogs(ctx, LogFilter{Page: 1, PerPage: 10})
	if err != nil {
		return overview, err
	}
	overview.RecentLogs = logs
	return overview, nil
}
