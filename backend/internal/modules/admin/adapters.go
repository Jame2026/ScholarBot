package admin

import (
	"context"

	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

// The adapters below are the only place where the admin module touches another
// module's concrete service. They convert the owning module's types into the
// small structs this module exposes, so admin use cases never depend on the
// internal shape of billing, payments or catalog.

// BillingAdapter adapts the billing service to BillingAdmin.
type BillingAdapter struct {
	Service billing.Service
}

// SubscriptionByPublicID resolves a subscription reference for staff screens.
func (a BillingAdapter) SubscriptionByPublicID(ctx context.Context, publicID string) (*SubscriptionRef, error) {
	sub, err := a.Service.SubscriptionByPublicID(ctx, publicID)
	if err != nil {
		return nil, err
	}
	return &SubscriptionRef{PublicID: sub.PublicID, UserID: sub.UserID, Status: sub.Status}, nil
}

// AdminActivate grants access manually.
func (a BillingAdapter) AdminActivate(ctx context.Context, subscriptionPublicID string, reason string) error {
	return a.Service.AdminActivateByPublicID(ctx, subscriptionPublicID, reason)
}

// CancelByStaff cancels a subscription on the student's behalf.
func (a BillingAdapter) CancelByStaff(ctx context.Context, subscriptionPublicID string, reason string) error {
	return a.Service.CancelByStaff(ctx, subscriptionPublicID, reason)
}

// StatsByStatus returns per-status subscription counts.
func (a BillingAdapter) StatsByStatus(ctx context.Context) (map[string]int64, error) {
	return a.Service.StatsByStatus(ctx)
}

// PaymentAdapter adapts the payments service to PaymentAdmin.
type PaymentAdapter struct {
	Service payments.Service
}

// AdminRefund refunds a paid order.
func (a PaymentAdapter) AdminRefund(ctx context.Context, orderPublicID string, amountMinor int64, reason string) (*payments.Refund, error) {
	return a.Service.AdminRefund(ctx, orderPublicID, amountMinor, reason)
}

// Stats returns payment counters for the dashboard.
func (a PaymentAdapter) Stats(ctx context.Context) (PaymentStatsRef, error) {
	stats, err := a.Service.Stats(ctx)
	if err != nil {
		return PaymentStatsRef{}, err
	}
	return PaymentStatsRef{
		PaidOrders:      stats.PaidOrders,
		AwaitingPayment: stats.AwaitingPayment,
		ExpiredOrders:   stats.ExpiredOrders,
	}, nil
}

// CatalogAdapter adapts the catalog service to CatalogAdmin.
type CatalogAdapter struct {
	Service catalog.Service
}

// SetPublished publishes or unpublishes a lesson after review.
func (a CatalogAdapter) SetPublished(ctx context.Context, lessonID int64, publish bool, reason string) error {
	return a.Service.SetPublished(ctx, lessonID, publish, reason)
}

// Stats returns content counters for the dashboard.
func (a CatalogAdapter) Stats(ctx context.Context) (CatalogStatsRef, error) {
	stats, err := a.Service.Stats(ctx)
	if err != nil {
		return CatalogStatsRef{}, err
	}
	return CatalogStatsRef{
		PublishedLessons: stats.PublishedLessons,
		DraftLessons:     stats.DraftLessons,
	}, nil
}

// AIAdapter adapts the tutor service to AIStatsReader.
type AIAdapter struct {
	Service ai.Service
}

// Stats returns tutor counters for the dashboard.
func (a AIAdapter) Stats(ctx context.Context) (AIStatsRef, error) {
	stats, err := a.Service.Stats(ctx)
	if err != nil {
		return AIStatsRef{}, err
	}
	return AIStatsRef{RequestsToday: stats.RequestsToday, FailedToday: stats.FailedToday}, nil
}

// NotificationsAdapter adapts the outbox to NotificationsStats.
type NotificationsAdapter struct {
	Service notifications.Service
}

// PendingCount returns the outbox backlog.
func (a NotificationsAdapter) PendingCount(ctx context.Context) (int64, error) {
	return a.Service.PendingCount(ctx)
}

// IdentityAdapter adapts the identity service to UserAdmin.
type IdentityAdapter struct {
	Service identity.Service
}

// GetByPublicID resolves a user for staff screens.
func (a IdentityAdapter) GetByPublicID(ctx context.Context, publicID string) (*identity.User, error) {
	return a.Service.GetByPublicID(ctx, publicID)
}

// GrantRole gives a user a role; identity enforces who may grant it.
func (a IdentityAdapter) GrantRole(ctx context.Context, by identity.Actor, userID int64, role string) (identity.RoleChange, error) {
	return a.Service.GrantRole(ctx, by, userID, role)
}

// RevokeRole removes a role; identity enforces who may revoke it.
func (a IdentityAdapter) RevokeRole(ctx context.Context, by identity.Actor, userID int64, role string) (identity.RoleChange, error) {
	return a.Service.RevokeRole(ctx, by, userID, role)
}

// SetStatus blocks or unblocks an account.
func (a IdentityAdapter) SetStatus(ctx context.Context, userID int64, status string) error {
	return a.Service.SetStatus(ctx, userID, status)
}

// Count returns the total user count.
func (a IdentityAdapter) Count(ctx context.Context) (int64, error) { return a.Service.Count(ctx) }

// CountStaff returns the number of staff members.
func (a IdentityAdapter) CountStaff(ctx context.Context) (int64, error) {
	return a.Service.CountStaff(ctx)
}
