package billing

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/cache"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/db"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/internal/support/money"

	"gorm.io/gorm"
)

// entitlementsCacheTTL keeps entitlement reads cheap while bounding staleness.
// Every subscription change deletes the user's key, so the window only matters
// for changes made by another process.
const entitlementsCacheTTL = 2 * time.Minute

// freeEntitlements is what a user without a live subscription may do. The free
// tier is data, not a special case in business logic, but a brand-new user has
// no subscription row at all, so this map is the documented default.
func freeEntitlements() Entitlements {
	return Entitlements{
		Limits: map[string]int64{
			EntitlementAIQuestionsPerDay: 3,
		},
		Flags: map[string]bool{
			EntitlementChannelAccess: false,
		},
	}
}

// Entitlements is the resolved capability set for a user. It is derived from
// plan_entitlements rows, never from plan names.
type Entitlements struct {
	Limits map[string]int64 `json:"limits"`
	Flags  map[string]bool  `json:"flags"`
	Scopes map[string]any   `json:"scopes,omitempty"`
	PlanID *int64           `json:"plan_id,omitempty"`
	Status string           `json:"status"`
}

// Can reports whether an on/off entitlement is granted.
func (e Entitlements) Can(key string) bool { return e.Flags[key] }

// Limit returns the numeric limit for key and whether one is configured.
func (e Entitlements) Limit(key string) (int64, bool) {
	value, ok := e.Limits[key]
	return value, ok
}

// Service is the billing use-case boundary. No other module may change
// subscriptions.status or write subscription_events.
type Service interface {
	ListPlans(ctx context.Context) ([]Plan, []PlanPrice, map[int64]Entitlements, error)
	ResolvePrice(ctx context.Context, planPriceID int64) (*Plan, *PlanPrice, error)

	EntitlementsFor(ctx context.Context, userID int64) (Entitlements, error)
	Can(ctx context.Context, userID int64, key string) (bool, error)
	Limit(ctx context.Context, userID int64, key string) (int64, error)
	HasLiveSubscription(ctx context.Context, userID int64) (bool, error)
	SubscriptionFor(ctx context.Context, userID int64) (*Subscription, error)
	SubscriptionByPublicID(ctx context.Context, publicID string) (*Subscription, error)
	SubscriptionByID(ctx context.Context, id int64) (*Subscription, error)
	EventsFor(ctx context.Context, subscriptionID int64, limit int) ([]SubscriptionEvent, error)

	// EnsurePending creates the pending subscription that an order pays for.
	EnsurePending(ctx context.Context, userID int64, planID, planPriceID int64) (*Subscription, error)
	// Activate marks a subscription active after a verified payment.
	Activate(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error)
	// Renew extends the current period after a verified renewal payment.
	Renew(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error)
	// Cancel schedules cancellation at the end of the current period.
	Cancel(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error)
	// AdminActivate grants a subscription manually; the caller writes an audit log.
	AdminActivate(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error)

	MarkPastDue(ctx context.Context, subscriptionID int64, graceUntil time.Time) (*Subscription, error)
	Expire(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error)
	RunExpirySweep(ctx context.Context, limit int) (int, error)
	SubscriptionsDue(ctx context.Context, before time.Time, limit int) ([]Subscription, error)
	SubscriptionsPastDueGrace(ctx context.Context, now time.Time, limit int) ([]Subscription, error)

	Stats(ctx context.Context) (BillingStats, error)
	ListSubscriptions(ctx context.Context, filter SubscriptionFilter) ([]Subscription, int64, error)
	PurgeEntitlementCache(ctx context.Context, userID int64) error

	// Staff-facing operations used by the admin module. Each requires a reason and
	// the admin module writes the audit row around the call.
	AdminActivateByPublicID(ctx context.Context, subscriptionPublicID string, reason string) error
	CancelByStaff(ctx context.Context, subscriptionPublicID string, reason string) error
	StatsByStatus(ctx context.Context) (map[string]int64, error)
	// SubscriptionsExpiringSoon lists active subscriptions ending in a window, for
	// renewal reminders.
	SubscriptionsExpiringSoon(ctx context.Context, from, to time.Time, limit int) ([]Subscription, error)
}

// BillingStats feeds the admin overview.
type BillingStats struct {
	ActiveSubscriptions int64 `json:"active_subscriptions"`
	PastDue             int64 `json:"past_due"`
	Pending             int64 `json:"pending"`
	Canceled            int64 `json:"canceled"`
	Expired             int64 `json:"expired"`
}

// NewService wires the billing service.
func NewService(
	repo Repository,
	transactor Transactor,
	entitlements cache.Cache,
	ids idgen.Generator,
	clk clock.Clock,
	log *slog.Logger,
	gracePeriod time.Duration,
) Service {
	if log == nil {
		log = slog.Default()
	}
	return &service{
		repo:        repo,
		tx:          transactor,
		cache:       entitlements,
		ids:         ids,
		clock:       clk,
		log:         log,
		gracePeriod: gracePeriod,
	}
}

type service struct {
	repo        Repository
	tx          Transactor
	cache       cache.Cache
	ids         idgen.Generator
	clock       clock.Clock
	log         *slog.Logger
	gracePeriod time.Duration
}

// ListPlans returns active plans with their prices and default entitlements.
func (s *service) ListPlans(ctx context.Context) ([]Plan, []PlanPrice, map[int64]Entitlements, error) {
	plans, err := s.repo.ListPlans(ctx)
	if err != nil {
		return nil, nil, nil, err
	}
	planIDs := make([]int64, 0, len(plans))
	for _, plan := range plans {
		planIDs = append(planIDs, plan.ID)
	}
	prices, err := s.repo.ListPrices(ctx, planIDs)
	if err != nil {
		return nil, nil, nil, err
	}
	rows, err := s.repo.ListEntitlements(ctx, planIDs)
	if err != nil {
		return nil, nil, nil, err
	}

	byPlan := make(map[int64]Entitlements, len(plans))
	for _, plan := range plans {
		byPlan[plan.ID] = Entitlements{
			Limits: map[string]int64{},
			Flags:  map[string]bool{},
			Scopes: map[string]any{},
			PlanID: &plan.ID,
			Status: "plan_default",
		}
	}
	for _, row := range rows {
		entitlements, ok := byPlan[row.PlanID]
		if !ok {
			continue
		}
		applyEntitlementRow(&entitlements, row)
		byPlan[row.PlanID] = entitlements
	}
	return plans, prices, byPlan, nil
}

// ResolvePrice loads a price and the plan it belongs to, rejecting inactive
// plans so a retired product cannot be purchased.
func (s *service) ResolvePrice(ctx context.Context, planPriceID int64) (*Plan, *PlanPrice, error) {
	price, err := s.repo.FindPrice(ctx, planPriceID)
	if err != nil {
		return nil, nil, err
	}
	if !price.IsActive {
		return nil, nil, apperrors.Conflict("this price is no longer available")
	}
	plan, err := s.repo.FindPlan(ctx, price.PlanID)
	if err != nil {
		return nil, nil, err
	}
	if !plan.IsActive {
		return nil, nil, apperrors.Conflict("this plan is no longer available")
	}
	return plan, price, nil
}

// EntitlementsFor resolves the effective entitlements for a user: the live
// subscription's plan if there is one, otherwise the free tier.
func (s *service) EntitlementsFor(ctx context.Context, userID int64) (Entitlements, error) {
	if cached, ok, err := cache.GetJSON[Entitlements](ctx, s.cache, entitlementsKey(userID)); err == nil && ok {
		if s.stillValid(ctx, userID, cached) {
			return cached, nil
		}
	}

	sub, err := s.repo.FindLiveByUser(ctx, userID)
	if err != nil {
		if apperrors.Is(err, apperrors.CodeNotFound) {
			free := freeEntitlements()
			free.Status = "free"
			return free, nil
		}
		return Entitlements{}, err
	}

	now := s.clock.Now()
	if !sub.GrantsAccessAt(now) {
		free := freeEntitlements()
		free.Status = "free"
		return free, nil
	}

	rows, err := s.repo.ListEntitlements(ctx, []int64{sub.PlanID})
	if err != nil {
		return Entitlements{}, err
	}
	entitlements := Entitlements{
		Limits: map[string]int64{},
		Flags:  map[string]bool{},
		Scopes: map[string]any{},
		PlanID: &sub.PlanID,
		Status: sub.Status,
	}
	for _, row := range rows {
		applyEntitlementRow(&entitlements, row)
	}

	if err := cache.SetJSON(ctx, s.cache, entitlementsKey(userID), entitlements, entitlementsCacheTTL); err != nil {
		s.log.WarnContext(ctx, "billing: failed to cache entitlements", slog.String("error", err.Error()))
	}
	return entitlements, nil
}

// stillValid guards against a cached grant surviving a cancellation made by
// another instance; the status and plan are re-checked cheaply.
func (s *service) stillValid(ctx context.Context, userID int64, cached Entitlements) bool {
	if cached.Status == "free" {
		return true
	}
	sub, err := s.repo.FindLiveByUser(ctx, userID)
	if err != nil {
		return apperrors.Is(err, apperrors.CodeNotFound) && cached.Status == "free"
	}
	return sub.GrantsAccessAt(s.clock.Now()) && cached.PlanID != nil && *cached.PlanID == sub.PlanID
}

// Can reports whether a boolean entitlement is granted.
func (s *service) Can(ctx context.Context, userID int64, key string) (bool, error) {
	entitlements, err := s.EntitlementsFor(ctx, userID)
	if err != nil {
		return false, err
	}
	return entitlements.Can(key), nil
}

// Limit returns a numeric entitlement limit, defaulting to zero when the plan
// does not configure the key.
func (s *service) Limit(ctx context.Context, userID int64, key string) (int64, error) {
	entitlements, err := s.EntitlementsFor(ctx, userID)
	if err != nil {
		return 0, err
	}
	value, ok := entitlements.Limit(key)
	if !ok {
		return 0, nil
	}
	return value, nil
}

// HasLiveSubscription reports whether the user has an access-granting plan.
func (s *service) HasLiveSubscription(ctx context.Context, userID int64) (bool, error) {
	entitlements, err := s.EntitlementsFor(ctx, userID)
	if err != nil {
		return false, err
	}
	return entitlements.Status == StatusActive || entitlements.Status == StatusPastDue, nil
}

// SubscriptionFor returns the user's live subscription.
func (s *service) SubscriptionFor(ctx context.Context, userID int64) (*Subscription, error) {
	return s.repo.FindLiveByUser(ctx, userID)
}

// SubscriptionByPublicID returns a subscription by external identifier.
func (s *service) SubscriptionByPublicID(ctx context.Context, publicID string) (*Subscription, error) {
	return s.repo.FindSubscriptionByPublicID(ctx, publicID)
}

// SubscriptionByID resolves a subscription by its internal identifier. It is
// used by the payments-to-billing handoff, which carries the numeric id.
func (s *service) SubscriptionByID(ctx context.Context, id int64) (*Subscription, error) {
	return s.repo.FindSubscriptionByID(ctx, id)
}

// EventsFor returns the audit trail of a subscription.
func (s *service) EventsFor(ctx context.Context, subscriptionID int64, limit int) ([]SubscriptionEvent, error) {
	return s.repo.ListEvents(ctx, subscriptionID, limit)
}

// EnsurePending returns the user's pending subscription for the given price,
// creating one when needed. It is idempotent so a retried checkout reuses the
// same row.
func (s *service) EnsurePending(ctx context.Context, userID int64, planID, planPriceID int64) (*Subscription, error) {
	if userID <= 0 || planID <= 0 || planPriceID <= 0 {
		return nil, apperrors.Validation("user, plan and price are required")
	}
	existing, err := s.repo.FindLiveByUser(ctx, userID)
	if err == nil {
		if existing.PlanPriceID == planPriceID {
			return existing, nil
		}
		return nil, apperrors.Conflict("you already have a pending or active subscription for another plan").
			WithDetail("subscription_id", existing.PublicID)
	}
	if !apperrors.Is(err, apperrors.CodeNotFound) {
		return nil, err
	}

	sub := &Subscription{
		PublicID:    s.ids.New(),
		UserID:      userID,
		PlanID:      planID,
		PlanPriceID: planPriceID,
		Status:      StatusPending,
	}
	if err := s.repo.CreateSubscription(ctx, sub); err != nil {
		return nil, err
	}
	if err := s.recordEvent(ctx, sub, EventCreated, "", StatusPending, "checkout started"); err != nil {
		return nil, err
	}
	if err := s.PurgeEntitlementCache(ctx, userID); err != nil {
		s.log.WarnContext(ctx, "billing: failed to purge entitlement cache", slog.String("error", err.Error()))
	}
	return sub, nil
}

// Activate moves a pending (or recovered) subscription to active and opens its
// first period.
func (s *service) Activate(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error) {
	return s.transition(ctx, subscriptionID, EventActivated, reason, func(sub *Subscription, now time.Time) (bool, error) {
		if sub.Status == StatusActive && sub.GrantsAccessAt(now) {
			return false, nil // Idempotent: already active for this period.
		}
		if sub.Status == StatusExpired || sub.Status == StatusCanceled {
			return false, apperrors.Conflict("this subscription has ended and cannot be reactivated")
		}
		price, err := s.repo.FindPrice(ctx, sub.PlanPriceID)
		if err != nil {
			return false, err
		}
		start := now
		end := addInterval(start, price.Interval, price.IntervalCount)
		sub.Status = StatusActive
		sub.CurrentPeriodStart = &start
		sub.CurrentPeriodEnd = &end
		sub.GraceUntil = nil
		sub.CancelAtPeriodEnd = false
		sub.CanceledAt = nil
		return true, nil
	})
}

// Renew extends the subscription for another interval.
func (s *service) Renew(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error) {
	return s.transition(ctx, subscriptionID, EventRenewed, reason, func(sub *Subscription, now time.Time) (bool, error) {
		if sub.Status == StatusExpired || sub.Status == StatusCanceled {
			return false, apperrors.Conflict("this subscription has ended and cannot be renewed")
		}
		price, err := s.repo.FindPrice(ctx, sub.PlanPriceID)
		if err != nil {
			return false, err
		}
		start := now
		if sub.CurrentPeriodEnd != nil && sub.CurrentPeriodEnd.After(now) {
			start = *sub.CurrentPeriodEnd
		}
		end := addInterval(start, price.Interval, price.IntervalCount)
		sub.Status = StatusActive
		sub.CurrentPeriodStart = &start
		sub.CurrentPeriodEnd = &end
		sub.GraceUntil = nil
		return true, nil
	})
}

// Cancel schedules cancellation at the end of the current period. Access
// continues until then, as specified in the architecture.
func (s *service) Cancel(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error) {
	return s.transition(ctx, subscriptionID, EventCancelScheduled, reason, func(sub *Subscription, now time.Time) (bool, error) {
		if sub.Status == StatusCanceled || sub.Status == StatusExpired {
			return false, apperrors.Conflict("subscription has already ended")
		}
		if sub.CancelAtPeriodEnd {
			return false, nil // Idempotent.
		}
		sub.CancelAtPeriodEnd = true
		canceledAt := now
		sub.CanceledAt = &canceledAt
		return true, nil
	})
}

// AdminActivate grants access immediately for a support case (bank transfer,
// goodwill). The admin module writes the audit log around this call.
func (s *service) AdminActivate(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error) {
	if reason == "" {
		return nil, apperrors.Validation("a reason is required for manual activation")
	}
	return s.transition(ctx, subscriptionID, EventManuallyActivated, reason, func(sub *Subscription, now time.Time) (bool, error) {
		price, err := s.repo.FindPrice(ctx, sub.PlanPriceID)
		if err != nil {
			return false, err
		}
		start := now
		end := addInterval(start, price.Interval, price.IntervalCount)
		sub.Status = StatusActive
		sub.CurrentPeriodStart = &start
		sub.CurrentPeriodEnd = &end
		sub.GraceUntil = nil
		sub.CancelAtPeriodEnd = false
		sub.CanceledAt = nil
		return true, nil
	})
}

// MarkPastDue moves an active subscription into its grace window after an
// unpaid renewal.
func (s *service) MarkPastDue(ctx context.Context, subscriptionID int64, graceUntil time.Time) (*Subscription, error) {
	return s.transition(ctx, subscriptionID, EventWentPastDue, "renewal unpaid", func(sub *Subscription, now time.Time) (bool, error) {
		if sub.Status != StatusActive {
			return false, nil
		}
		sub.Status = StatusPastDue
		sub.GraceUntil = &graceUntil
		return true, nil
	})
}

// Expire ends a subscription. Access stops immediately.
func (s *service) Expire(ctx context.Context, subscriptionID int64, reason string) (*Subscription, error) {
	return s.transition(ctx, subscriptionID, EventExpired, reason, func(sub *Subscription, now time.Time) (bool, error) {
		if sub.Status == StatusExpired {
			return false, nil
		}
		sub.Status = StatusExpired
		return true, nil
	})
}

// RunExpirySweep expires canceled subscriptions whose period has ended and
// past-due subscriptions whose grace window closed. It is safe to re-run.
func (s *service) RunExpirySweep(ctx context.Context, limit int) (int, error) {
	now := s.clock.Now()
	affected := 0

	due, err := s.repo.ListSubscriptionsDue(ctx, now, limit)
	if err != nil {
		return 0, err
	}
	for _, sub := range due {
		if !sub.CancelAtPeriodEnd {
			continue // Awaiting a renewal payment; the payment flow decides.
		}
		if _, err := s.Expire(ctx, sub.ID, "period ended after cancellation"); err != nil {
			s.log.ErrorContext(ctx, "billing: failed to expire subscription",
				slog.Int64("subscription_id", sub.ID), slog.String("error", err.Error()))
			continue
		}
		affected++
	}

	pastDue, err := s.repo.ListPastDueEnded(ctx, now, limit)
	if err != nil {
		return affected, err
	}
	for _, sub := range pastDue {
		if _, err := s.Expire(ctx, sub.ID, "grace period ended"); err != nil {
			s.log.ErrorContext(ctx, "billing: failed to expire past-due subscription",
				slog.Int64("subscription_id", sub.ID), slog.String("error", err.Error()))
			continue
		}
		affected++
	}
	return affected, nil
}

// SubscriptionsDue returns active subscriptions whose period ended.
func (s *service) SubscriptionsDue(ctx context.Context, before time.Time, limit int) ([]Subscription, error) {
	return s.repo.ListSubscriptionsDue(ctx, before, limit)
}

// SubscriptionsPastDueGrace returns past-due subscriptions past their grace end.
func (s *service) SubscriptionsPastDueGrace(ctx context.Context, now time.Time, limit int) ([]Subscription, error) {
	return s.repo.ListPastDueEnded(ctx, now, limit)
}

// Stats returns subscription counters for the admin overview.
func (s *service) Stats(ctx context.Context) (BillingStats, error) {
	var stats BillingStats
	counters := []struct {
		status string
		target *int64
	}{
		{StatusActive, &stats.ActiveSubscriptions},
		{StatusPastDue, &stats.PastDue},
		{StatusPending, &stats.Pending},
		{StatusCanceled, &stats.Canceled},
		{StatusExpired, &stats.Expired},
	}
	for _, counter := range counters {
		total, err := s.repo.CountByStatus(ctx, counter.status)
		if err != nil {
			return BillingStats{}, err
		}
		*counter.target = total
	}
	return stats, nil
}

// ListSubscriptions is the admin listing.
func (s *service) ListSubscriptions(ctx context.Context, filter SubscriptionFilter) ([]Subscription, int64, error) {
	return s.repo.ListSubscriptions(ctx, filter)
}

// PurgeEntitlementCache invalidates the cached entitlement set for a user.
func (s *service) PurgeEntitlementCache(ctx context.Context, userID int64) error {
	if s.cache == nil {
		return nil
	}
	return s.cache.Delete(ctx, entitlementsKey(userID))
}

// AdminActivateByPublicID grants access by external subscription id, for staff
// actions. The admin module validates the reason and writes the audit row.
func (s *service) AdminActivateByPublicID(ctx context.Context, subscriptionPublicID string, reason string) error {
	sub, err := s.repo.FindSubscriptionByPublicID(ctx, subscriptionPublicID)
	if err != nil {
		return err
	}
	_, err = s.AdminActivate(ctx, sub.ID, reason)
	return err
}

// CancelByStaff schedules cancellation on the student's behalf.
func (s *service) CancelByStaff(ctx context.Context, subscriptionPublicID string, reason string) error {
	sub, err := s.repo.FindSubscriptionByPublicID(ctx, subscriptionPublicID)
	if err != nil {
		return err
	}
	_, err = s.Cancel(ctx, sub.ID, reason)
	return err
}

// StatsByStatus returns subscription counts per status for the admin overview.
func (s *service) StatsByStatus(ctx context.Context) (map[string]int64, error) {
	out := map[string]int64{}
	for _, status := range []string{StatusActive, StatusPastDue, StatusPending, StatusCanceled, StatusExpired} {
		total, err := s.repo.CountByStatus(ctx, status)
		if err != nil {
			return nil, err
		}
		out[status] = total
	}
	return out, nil
}

// transition applies a state change inside one transaction and appends an event
// row only when something actually changed. Mutators report whether they changed
// state, which makes every transition idempotent: a replayed webhook or a
// repeated admin action writes no duplicate history and moves no period bounds.
func (s *service) transition(
	ctx context.Context,
	subscriptionID int64,
	eventType string,
	reason string,
	mutate func(sub *Subscription, now time.Time) (bool, error),
) (*Subscription, error) {
	var updated *Subscription
	err := s.tx.Transact(ctx, func(txCtx context.Context, repo Repository) error {
		sub, err := repo.FindSubscriptionByID(txCtx, subscriptionID)
		if err != nil {
			return err
		}
		fromStatus := sub.Status
		now := s.clock.Now()
		changed, err := mutate(sub, now)
		if err != nil {
			return err
		}
		if !changed {
			updated = sub
			return nil
		}
		sub.UpdatedAt = now
		if err := repo.UpdateSubscription(txCtx, sub); err != nil {
			return err
		}

		event := &SubscriptionEvent{
			SubscriptionID: sub.ID,
			Type:           eventType,
			ToStatus:       sub.Status,
			Payload:        "{}",
		}
		if fromStatus != sub.Status {
			event.FromStatus = &fromStatus
		}
		if reason != "" {
			event.Reason = &reason
		}
		if err := repo.CreateEvent(txCtx, event); err != nil {
			return err
		}
		updated = sub
		return nil
	})
	if err != nil {
		return nil, err
	}
	if updated == nil {
		return nil, apperrors.InternalMsg("subscription transition produced no state")
	}
	if err := s.PurgeEntitlementCache(ctx, updated.UserID); err != nil {
		s.log.WarnContext(ctx, "billing: failed to purge entitlement cache", slog.String("error", err.Error()))
	}
	s.log.InfoContext(ctx, "billing: subscription transition",
		slog.String("subscription_public_id", updated.PublicID),
		slog.String("event", eventType),
		slog.String("status", updated.Status),
	)
	return updated, nil
}

func (s *service) recordEvent(ctx context.Context, sub *Subscription, eventType, fromStatus, toStatus, reason string) error {
	event := &SubscriptionEvent{
		SubscriptionID: sub.ID,
		Type:           eventType,
		ToStatus:       toStatus,
		Payload:        "{}",
	}
	if fromStatus != "" {
		event.FromStatus = &fromStatus
	}
	if reason != "" {
		event.Reason = &reason
	}
	return s.repo.CreateEvent(ctx, event)
}

func entitlementsKey(userID int64) string {
	return fmt.Sprintf("entitlements:user:%d", userID)
}

// applyEntitlementRow decodes one plan_entitlements row into the entitlement set.
// A malformed value is treated as "not granted" and logged rather than failing
// the whole request: entitlements are safety-relevant, so the conservative
// outcome is denial.
func applyEntitlementRow(entitlements *Entitlements, row PlanEntitlement) {
	var raw any
	if err := json.Unmarshal([]byte(row.Value), &raw); err != nil {
		return
	}
	if entitlements.Limits == nil {
		entitlements.Limits = map[string]int64{}
	}
	if entitlements.Flags == nil {
		entitlements.Flags = map[string]bool{}
	}
	if entitlements.Scopes == nil {
		entitlements.Scopes = map[string]any{}
	}

	switch value := raw.(type) {
	case bool:
		entitlements.Flags[row.Key] = value
	case float64:
		entitlements.Limits[row.Key] = int64(value)
	case string:
		entitlements.Scopes[row.Key] = value
	default:
		entitlements.Scopes[row.Key] = raw
	}
}

// addInterval advances a UTC instant by whole calendar-ish intervals. Months are
// handled with AddDate so a period boundary stays on the same day of month.
func addInterval(start time.Time, interval string, count int) time.Time {
	if count < 1 {
		count = 1
	}
	switch interval {
	case IntervalMonth:
		return start.AddDate(0, count, 0)
	case IntervalQuarter:
		return start.AddDate(0, 3*count, 0)
	case IntervalYear:
		return start.AddDate(count, 0, 0)
	default:
		return start.AddDate(0, count, 0)
	}
}

// MoneyFromPrice converts a plan price into the money type so callers never do
// their own minor-unit arithmetic.
func MoneyFromPrice(price *PlanPrice) (money.Amount, error) {
	currency := money.Currency(price.Currency)
	if !currency.Valid() {
		return money.Amount{}, fmt.Errorf("billing: unsupported currency %q", price.Currency)
	}
	return money.New(price.AmountMinor, currency), nil
}

// ErrNoSubscription wraps the common "user has nothing live" case so callers can
// branch with errors.Is.
var ErrNoSubscription = errors.New("billing: no live subscription")

// Transactor runs a unit of work against a repository bound to one database
// transaction. Keeping it an interface lets service tests run without a
// database while production still commits state and events atomically.
type Transactor interface {
	Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error
}

// GormTransactor adapts a *gorm.DB into the Transactor contract, so transaction
// ownership stays in the service layer rather than leaking into handlers.
type GormTransactor struct {
	DB *gorm.DB
	// Repo is the root repository the transaction handle is applied to.
	Repo Repository
}

// Transact runs fn in a transaction, passing a transaction-bound repository.
func (t GormTransactor) Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error {
	if t.DB == nil {
		// Unit tests without a database still exercise the service logic.
		return fn(ctx, t.Repo)
	}
	return db.InTx(ctx, t.DB, func(tx *gorm.DB) error {
		return fn(ctx, t.Repo.WithTx(tx))
	})
}

// SubscriptionsExpiringSoon lists subscriptions whose period ends inside the
// window, used by the scheduler for renewal reminders.
func (s *service) SubscriptionsExpiringSoon(ctx context.Context, from, to time.Time, limit int) ([]Subscription, error) {
	return s.repo.ListExpiringSoon(ctx, from, to, limit)
}
