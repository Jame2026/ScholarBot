package billing

import (
	"context"
	"sort"
	"sync"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// fakeRepository is an in-memory Repository used by the state-machine tests. It
// mirrors the real constraints that matter to the service: unique live
// subscription per user, append-only events, and no deleted history.
type fakeRepository struct {
	mu            sync.Mutex
	plans         map[int64]Plan
	prices        map[int64]PlanPrice
	entitlements  map[int64][]PlanEntitlement
	subscriptions map[int64]*Subscription
	events        []SubscriptionEvent
	coupons       map[string]Coupon
	redemptions   []CouponRedemption
	nextID        int64
	nextEventID   int64
}

func newFakeRepository() *fakeRepository {
	return &fakeRepository{
		plans:         map[int64]Plan{},
		prices:        map[int64]PlanPrice{},
		entitlements:  map[int64][]PlanEntitlement{},
		subscriptions: map[int64]*Subscription{},
		coupons:       map[string]Coupon{},
		nextID:        1,
		nextEventID:   1,
	}
}

// seedPlan registers a plan with one price and its entitlements.
func (f *fakeRepository) seedPlan(code string, amountMinor int64, interval string, entitlements map[string]string) (Plan, PlanPrice) {
	f.mu.Lock()
	defer f.mu.Unlock()

	planID := f.nextID
	f.nextID++
	plan := Plan{ID: planID, Code: code, NameKm: code, NameEn: code, Tier: code, IsActive: true}
	f.plans[planID] = plan

	priceID := f.nextID
	f.nextID++
	price := PlanPrice{
		ID: priceID, PlanID: planID, Currency: CurrencyUSD,
		AmountMinor: amountMinor, Interval: interval, IntervalCount: 1, IsActive: true,
	}
	f.prices[priceID] = price

	for key, value := range entitlements {
		f.entitlements[planID] = append(f.entitlements[planID], PlanEntitlement{
			ID: f.nextID, PlanID: planID, Key: key, Value: value,
		})
		f.nextID++
	}
	return plan, price
}

func (f *fakeRepository) WithTx(_ *gorm.DB) Repository { return f }

func (f *fakeRepository) ListPlans(context.Context) ([]Plan, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]Plan, 0, len(f.plans))
	for _, plan := range f.plans {
		if plan.IsActive {
			out = append(out, plan)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}

func (f *fakeRepository) ListPrices(_ context.Context, planIDs []int64) ([]PlanPrice, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []PlanPrice
	for _, price := range f.prices {
		for _, planID := range planIDs {
			if price.PlanID == planID && price.IsActive {
				out = append(out, price)
			}
		}
	}
	return out, nil
}

func (f *fakeRepository) FindPrice(_ context.Context, id int64) (*PlanPrice, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	price, ok := f.prices[id]
	if !ok {
		return nil, apperrors.NotFound("plan price not found")
	}
	return &price, nil
}

func (f *fakeRepository) ListEntitlements(_ context.Context, planIDs []int64) ([]PlanEntitlement, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []PlanEntitlement
	for _, planID := range planIDs {
		out = append(out, f.entitlements[planID]...)
	}
	return out, nil
}

func (f *fakeRepository) FindPlan(_ context.Context, id int64) (*Plan, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	plan, ok := f.plans[id]
	if !ok {
		return nil, apperrors.NotFound("plan not found")
	}
	return &plan, nil
}

func (f *fakeRepository) FindPlanByCode(_ context.Context, code string) (*Plan, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, plan := range f.plans {
		if plan.Code == code {
			cloned := plan
			return &cloned, nil
		}
	}
	return nil, apperrors.NotFound("plan not found")
}

func (f *fakeRepository) FindSubscriptionByPublicID(_ context.Context, publicID string) (*Subscription, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, sub := range f.subscriptions {
		if sub.PublicID == publicID {
			cloned := *sub
			return &cloned, nil
		}
	}
	return nil, apperrors.NotFound("subscription not found")
}

func (f *fakeRepository) FindLiveByUser(_ context.Context, userID int64) (*Subscription, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var best *Subscription
	for _, sub := range f.subscriptions {
		if sub.UserID != userID || !sub.IsLive() {
			continue
		}
		if best == nil || sub.ID > best.ID {
			cloned := *sub
			best = &cloned
		}
	}
	if best == nil {
		return nil, apperrors.NotFound("subscription not found")
	}
	return best, nil
}

func (f *fakeRepository) FindSubscriptionByID(_ context.Context, id int64) (*Subscription, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	sub, ok := f.subscriptions[id]
	if !ok {
		return nil, apperrors.NotFound("subscription not found")
	}
	cloned := *sub
	return &cloned, nil
}

func (f *fakeRepository) CreateSubscription(_ context.Context, sub *Subscription) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if sub.ID == 0 {
		sub.ID = f.nextID
		f.nextID++
	}
	if sub.CreatedAt.IsZero() {
		sub.CreatedAt = time.Now().UTC()
	}
	cloned := *sub
	f.subscriptions[sub.ID] = &cloned
	return nil
}

func (f *fakeRepository) UpdateSubscription(_ context.Context, sub *Subscription) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if _, ok := f.subscriptions[sub.ID]; !ok {
		return apperrors.NotFound("subscription not found")
	}
	// Enforce the one-live-subscription-per-user constraint like the partial
	// unique index does.
	if sub.IsLive() {
		for id, other := range f.subscriptions {
			if id != sub.ID && other.UserID == sub.UserID && other.IsLive() {
				return apperrors.Conflict("user already has a live subscription")
			}
		}
	}
	cloned := *sub
	f.subscriptions[sub.ID] = &cloned
	return nil
}

func (f *fakeRepository) CreateEvent(_ context.Context, event *SubscriptionEvent) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	event.ID = f.nextEventID
	f.nextEventID++
	if event.CreatedAt.IsZero() {
		event.CreatedAt = time.Now().UTC()
	}
	f.events = append(f.events, *event)
	return nil
}

func (f *fakeRepository) ListEvents(_ context.Context, subscriptionID int64, limit int) ([]SubscriptionEvent, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []SubscriptionEvent
	for _, event := range f.events {
		if event.SubscriptionID == subscriptionID {
			out = append(out, event)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID > out[j].ID })
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

func (f *fakeRepository) ListSubscriptionsDue(_ context.Context, before time.Time, _ int) ([]Subscription, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Subscription
	for _, sub := range f.subscriptions {
		if sub.Status == StatusActive && sub.CurrentPeriodEnd != nil && !sub.CurrentPeriodEnd.After(before) {
			out = append(out, *sub)
		}
	}
	return out, nil
}

func (f *fakeRepository) ListPastDueEnded(_ context.Context, now time.Time, _ int) ([]Subscription, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Subscription
	for _, sub := range f.subscriptions {
		if sub.Status == StatusPastDue && sub.GraceUntil != nil && !sub.GraceUntil.After(now) {
			out = append(out, *sub)
		}
	}
	return out, nil
}

func (f *fakeRepository) ListExpiringSoon(_ context.Context, from, to time.Time, _ int) ([]Subscription, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Subscription
	for _, sub := range f.subscriptions {
		if sub.Status != StatusActive || sub.CurrentPeriodEnd == nil || sub.CancelAtPeriodEnd {
			continue
		}
		if !sub.CurrentPeriodEnd.Before(from) && !sub.CurrentPeriodEnd.After(to) {
			out = append(out, *sub)
		}
	}
	return out, nil
}

func (f *fakeRepository) ListSubscriptions(_ context.Context, filter SubscriptionFilter) ([]Subscription, int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Subscription
	for _, sub := range f.subscriptions {
		if filter.Status != "" && sub.Status != filter.Status {
			continue
		}
		if filter.UserID != nil && sub.UserID != *filter.UserID {
			continue
		}
		out = append(out, *sub)
	}
	return out, int64(len(out)), nil
}

func (f *fakeRepository) CountByStatus(_ context.Context, status string) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var total int64
	for _, sub := range f.subscriptions {
		if sub.Status == status {
			total++
		}
	}
	return total, nil
}

func (f *fakeRepository) CountActiveWithPlan(_ context.Context, planID int64) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var total int64
	for _, sub := range f.subscriptions {
		if sub.PlanID == planID && (sub.Status == StatusActive || sub.Status == StatusPastDue) {
			total++
		}
	}
	return total, nil
}

func (f *fakeRepository) FindCouponByCode(_ context.Context, code string) (*Coupon, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	coupon, ok := f.coupons[code]
	if !ok {
		return nil, apperrors.NotFound("coupon not found")
	}
	return &coupon, nil
}

func (f *fakeRepository) CountRedemptions(_ context.Context, couponID int64) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var total int64
	for _, redemption := range f.redemptions {
		if redemption.CouponID == couponID {
			total++
		}
	}
	return total, nil
}

func (f *fakeRepository) CreateRedemption(_ context.Context, redemption *CouponRedemption) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.redemptions = append(f.redemptions, *redemption)
	return nil
}

// eventTypes returns the recorded event types for a subscription, oldest first.
func (f *fakeRepository) eventTypes(subscriptionID int64) []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []string
	for _, event := range f.events {
		if event.SubscriptionID == subscriptionID {
			out = append(out, event.Type)
		}
	}
	return out
}

// subscriptionSnapshot returns a copy of a stored subscription.
func (f *fakeRepository) subscriptionSnapshot(id int64) Subscription {
	f.mu.Lock()
	defer f.mu.Unlock()
	return *f.subscriptions[id]
}

// fakeTransactor runs work inline, which is enough because the fake repository
// applies every write immediately.
type fakeTransactor struct {
	repo Repository
}

func (t fakeTransactor) Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error {
	return fn(ctx, t.repo)
}
