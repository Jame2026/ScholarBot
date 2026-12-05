package billing

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// Repository is the persistence boundary for plans, subscriptions and coupons.
type Repository interface {
	ListPlans(ctx context.Context) ([]Plan, error)
	ListPrices(ctx context.Context, planIDs []int64) ([]PlanPrice, error)
	FindPrice(ctx context.Context, id int64) (*PlanPrice, error)
	ListEntitlements(ctx context.Context, planIDs []int64) ([]PlanEntitlement, error)
	FindPlan(ctx context.Context, id int64) (*Plan, error)
	FindPlanByCode(ctx context.Context, code string) (*Plan, error)

	FindSubscriptionByPublicID(ctx context.Context, publicID string) (*Subscription, error)
	FindLiveByUser(ctx context.Context, userID int64) (*Subscription, error)
	FindSubscriptionByID(ctx context.Context, id int64) (*Subscription, error)
	CreateSubscription(ctx context.Context, sub *Subscription) error
	// UpdateSubscription persists mutable subscription fields. Only the billing
	// service calls it, and only alongside an event write.
	UpdateSubscription(ctx context.Context, sub *Subscription) error
	CreateEvent(ctx context.Context, event *SubscriptionEvent) error
	ListEvents(ctx context.Context, subscriptionID int64, limit int) ([]SubscriptionEvent, error)

	ListSubscriptionsDue(ctx context.Context, before time.Time, limit int) ([]Subscription, error)
	ListPastDueEnded(ctx context.Context, now time.Time, limit int) ([]Subscription, error)
	ListExpiringSoon(ctx context.Context, from, to time.Time, limit int) ([]Subscription, error)
	ListSubscriptions(ctx context.Context, filter SubscriptionFilter) ([]Subscription, int64, error)
	CountByStatus(ctx context.Context, status string) (int64, error)
	CountActiveWithPlan(ctx context.Context, planID int64) (int64, error)

	FindCouponByCode(ctx context.Context, code string) (*Coupon, error)
	CountRedemptions(ctx context.Context, couponID int64) (int64, error)
	CreateRedemption(ctx context.Context, redemption *CouponRedemption) error

	// WithTx returns a repository bound to the given transaction so multi-row
	// state changes and their event rows commit or roll back together.
	WithTx(tx *gorm.DB) Repository
}

// SubscriptionFilter narrows an admin subscription list.
type SubscriptionFilter struct {
	Status  string
	UserID  *int64
	PlanID  *int64
	Page    int
	PerPage int
}

// NewRepository builds the GORM-backed billing repository.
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

func (r *repository) ListPlans(ctx context.Context) ([]Plan, error) {
	var plans []Plan
	err := r.db.WithContext(ctx).Where("is_active = ?", true).Order("tier ASC, id ASC").Find(&plans).Error
	if err != nil {
		return nil, fmt.Errorf("billing: list plans: %w", err)
	}
	return plans, nil
}

func (r *repository) ListPrices(ctx context.Context, planIDs []int64) ([]PlanPrice, error) {
	if len(planIDs) == 0 {
		return nil, nil
	}
	var prices []PlanPrice
	err := r.db.WithContext(ctx).Where("plan_id IN ? AND is_active = ?", planIDs, true).
		Order("plan_id ASC, amount_minor ASC").Find(&prices).Error
	if err != nil {
		return nil, fmt.Errorf("billing: list plan prices: %w", err)
	}
	return prices, nil
}

func (r *repository) FindPrice(ctx context.Context, id int64) (*PlanPrice, error) {
	var price PlanPrice
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&price).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("plan price not found")
	}
	if err != nil {
		return nil, fmt.Errorf("billing: find plan price: %w", err)
	}
	return &price, nil
}

func (r *repository) ListEntitlements(ctx context.Context, planIDs []int64) ([]PlanEntitlement, error) {
	if len(planIDs) == 0 {
		return nil, nil
	}
	var entitlements []PlanEntitlement
	err := r.db.WithContext(ctx).Where("plan_id IN ?", planIDs).Find(&entitlements).Error
	if err != nil {
		return nil, fmt.Errorf("billing: list plan entitlements: %w", err)
	}
	return entitlements, nil
}

func (r *repository) FindPlan(ctx context.Context, id int64) (*Plan, error) {
	var plan Plan
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&plan).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("plan not found")
	}
	if err != nil {
		return nil, fmt.Errorf("billing: find plan: %w", err)
	}
	return &plan, nil
}

func (r *repository) FindPlanByCode(ctx context.Context, code string) (*Plan, error) {
	var plan Plan
	err := r.db.WithContext(ctx).Where("code = ?", code).Take(&plan).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("plan not found")
	}
	if err != nil {
		return nil, fmt.Errorf("billing: find plan by code: %w", err)
	}
	return &plan, nil
}

func (r *repository) FindSubscriptionByPublicID(ctx context.Context, publicID string) (*Subscription, error) {
	var sub Subscription
	err := r.db.WithContext(ctx).Where("public_id = ?", publicID).Take(&sub).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("subscription not found")
	}
	if err != nil {
		return nil, fmt.Errorf("billing: find subscription: %w", err)
	}
	return &sub, nil
}

func (r *repository) FindSubscriptionByID(ctx context.Context, id int64) (*Subscription, error) {
	var sub Subscription
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&sub).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("subscription not found")
	}
	if err != nil {
		return nil, fmt.Errorf("billing: find subscription: %w", err)
	}
	return &sub, nil
}

func (r *repository) FindLiveByUser(ctx context.Context, userID int64) (*Subscription, error) {
	var sub Subscription
	err := r.db.WithContext(ctx).
		Where("user_id = ? AND status IN ?", userID, []string{StatusPending, StatusActive, StatusPastDue}).
		Order("id DESC").Take(&sub).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("subscription not found")
	}
	if err != nil {
		return nil, fmt.Errorf("billing: find live subscription: %w", err)
	}
	return &sub, nil
}

func (r *repository) CreateSubscription(ctx context.Context, sub *Subscription) error {
	if err := r.db.WithContext(ctx).Create(sub).Error; err != nil {
		return fmt.Errorf("billing: create subscription: %w", err)
	}
	return nil
}

func (r *repository) UpdateSubscription(ctx context.Context, sub *Subscription) error {
	err := r.db.WithContext(ctx).Model(&Subscription{}).Where("id = ?", sub.ID).
		Updates(map[string]any{
			"plan_id":              sub.PlanID,
			"plan_price_id":        sub.PlanPriceID,
			"status":               sub.Status,
			"current_period_start": sub.CurrentPeriodStart,
			"current_period_end":   sub.CurrentPeriodEnd,
			"cancel_at_period_end": sub.CancelAtPeriodEnd,
			"canceled_at":          sub.CanceledAt,
			"grace_until":          sub.GraceUntil,
			"updated_at":           gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("billing: update subscription %d: %w", sub.ID, err)
	}
	return nil
}

func (r *repository) CreateEvent(ctx context.Context, event *SubscriptionEvent) error {
	if err := r.db.WithContext(ctx).Create(event).Error; err != nil {
		return fmt.Errorf("billing: create subscription event: %w", err)
	}
	return nil
}

func (r *repository) ListEvents(ctx context.Context, subscriptionID int64, limit int) ([]SubscriptionEvent, error) {
	if limit <= 0 {
		limit = 50
	}
	var events []SubscriptionEvent
	err := r.db.WithContext(ctx).Where("subscription_id = ?", subscriptionID).
		Order("id DESC").Limit(limit).Find(&events).Error
	if err != nil {
		return nil, fmt.Errorf("billing: list subscription events: %w", err)
	}
	return events, nil
}

func (r *repository) ListSubscriptionsDue(ctx context.Context, before time.Time, limit int) ([]Subscription, error) {
	if limit <= 0 {
		limit = 100
	}
	var subs []Subscription
	err := r.db.WithContext(ctx).
		Where("status = ? AND current_period_end IS NOT NULL AND current_period_end <= ?", StatusActive, before).
		Order("current_period_end ASC").Limit(limit).Find(&subs).Error
	if err != nil {
		return nil, fmt.Errorf("billing: list subscriptions due: %w", err)
	}
	return subs, nil
}

func (r *repository) ListPastDueEnded(ctx context.Context, now time.Time, limit int) ([]Subscription, error) {
	if limit <= 0 {
		limit = 100
	}
	var subs []Subscription
	err := r.db.WithContext(ctx).
		Where("status = ? AND grace_until IS NOT NULL AND grace_until <= ?", StatusPastDue, now).
		Order("grace_until ASC").Limit(limit).Find(&subs).Error
	if err != nil {
		return nil, fmt.Errorf("billing: list past due subscriptions: %w", err)
	}
	return subs, nil
}

func (r *repository) ListExpiringSoon(ctx context.Context, from, to time.Time, limit int) ([]Subscription, error) {
	if limit <= 0 {
		limit = 100
	}
	var subs []Subscription
	err := r.db.WithContext(ctx).
		Where("status = ? AND cancel_at_period_end = ? AND current_period_end BETWEEN ? AND ?", StatusActive, false, from, to).
		Order("current_period_end ASC").Limit(limit).Find(&subs).Error
	if err != nil {
		return nil, fmt.Errorf("billing: list expiring subscriptions: %w", err)
	}
	return subs, nil
}

func (r *repository) ListSubscriptions(ctx context.Context, filter SubscriptionFilter) ([]Subscription, int64, error) {
	query := r.db.WithContext(ctx).Model(&Subscription{})
	if filter.Status != "" {
		query = query.Where("status = ?", filter.Status)
	}
	if filter.UserID != nil {
		query = query.Where("user_id = ?", *filter.UserID)
	}
	if filter.PlanID != nil {
		query = query.Where("plan_id = ?", *filter.PlanID)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("billing: count subscriptions: %w", err)
	}

	page, perPage := filter.Page, filter.PerPage
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 20
	}

	var subs []Subscription
	err := query.Order("id DESC").Offset((page - 1) * perPage).Limit(perPage).Find(&subs).Error
	if err != nil {
		return nil, 0, fmt.Errorf("billing: list subscriptions: %w", err)
	}
	return subs, total, nil
}

func (r *repository) CountByStatus(ctx context.Context, status string) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).Model(&Subscription{}).Where("status = ?", status).Count(&total).Error; err != nil {
		return 0, fmt.Errorf("billing: count subscriptions by status: %w", err)
	}
	return total, nil
}

func (r *repository) CountActiveWithPlan(ctx context.Context, planID int64) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Model(&Subscription{}).
		Where("plan_id = ? AND status IN ?", planID, []string{StatusActive, StatusPastDue}).Count(&total).Error
	if err != nil {
		return 0, fmt.Errorf("billing: count active subscriptions for plan: %w", err)
	}
	return total, nil
}

func (r *repository) FindCouponByCode(ctx context.Context, code string) (*Coupon, error) {
	var coupon Coupon
	err := r.db.WithContext(ctx).Where("code = ?", code).Take(&coupon).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("coupon not found")
	}
	if err != nil {
		return nil, fmt.Errorf("billing: find coupon: %w", err)
	}
	return &coupon, nil
}

func (r *repository) CountRedemptions(ctx context.Context, couponID int64) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).Model(&CouponRedemption{}).Where("coupon_id = ?", couponID).Count(&total).Error; err != nil {
		return 0, fmt.Errorf("billing: count coupon redemptions: %w", err)
	}
	return total, nil
}

func (r *repository) CreateRedemption(ctx context.Context, redemption *CouponRedemption) error {
	if err := r.db.WithContext(ctx).Create(redemption).Error; err != nil {
		return fmt.Errorf("billing: create coupon redemption: %w", err)
	}
	return nil
}

// GormTransactor adapts a *gorm.DB into the Transactor contract, so transaction
// ownership stays in the service layer rather than leaking into handlers.
type GormTransactor struct {
	DB *gorm.DB
	// Repo is the root repository the transaction handle is applied to.
	Repo Repository
}
