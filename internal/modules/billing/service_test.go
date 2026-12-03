package billing

import (
	"context"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/cache"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/internal/platform/logger"
)

var testNow = time.Date(2026, 3, 1, 9, 0, 0, 0, time.UTC)

func newTestService(t *testing.T) (Service, *fakeRepository, *clock.Fake) {
	t.Helper()
	repo := newFakeRepository()
	clk := clock.NewFake(testNow)
	svc := NewService(
		repo,
		fakeTransactor{repo: repo},
		cache.NewMemory(),
		idgen.New(),
		clk,
		logger.Discard(),
		3*24*time.Hour,
	)
	return svc, repo, clk
}

func TestEnsurePending_CreatesOnceAndIsIdempotent(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, map[string]string{
		EntitlementAIQuestionsPerDay: `20`,
		EntitlementChannelAccess:     `true`,
	})
	ctx := context.Background()

	first, err := svc.EnsurePending(ctx, 42, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	if first.Status != StatusPending {
		t.Fatalf("status = %q, want pending", first.Status)
	}
	if first.PublicID == "" {
		t.Fatal("expected a public id")
	}

	second, err := svc.EnsurePending(ctx, 42, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("second EnsurePending() error = %v", err)
	}
	if second.ID != first.ID {
		t.Fatalf("expected the same subscription, got %d and %d", first.ID, second.ID)
	}

	events := repo.eventTypes(first.ID)
	if len(events) != 1 || events[0] != EventCreated {
		t.Fatalf("events = %#v, want exactly one created event", events)
	}
}

func TestEnsurePending_RejectsSecondLiveSubscription(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	planA, priceA := repo.seedPlan("pro", 500, IntervalMonth, nil)
	planB, priceB := repo.seedPlan("max", 1500, IntervalMonth, nil)
	ctx := context.Background()

	if _, err := svc.EnsurePending(ctx, 7, planA.ID, priceA.ID); err != nil {
		t.Fatalf("first EnsurePending() error = %v", err)
	}
	_, err := svc.EnsurePending(ctx, 7, planB.ID, priceB.ID)
	if !apperrors.Is(err, apperrors.CodeConflict) {
		t.Fatalf("expected conflict, got %v", err)
	}
}

func TestActivate_OpensPeriodAndWritesEvent(t *testing.T) {
	t.Parallel()

	svc, repo, clk := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, nil)
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 9, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}

	active, err := svc.Activate(ctx, sub.ID, "payment verified")
	if err != nil {
		t.Fatalf("Activate() error = %v", err)
	}
	if active.Status != StatusActive {
		t.Fatalf("status = %q, want active", active.Status)
	}
	if active.CurrentPeriodStart == nil || !active.CurrentPeriodStart.Equal(clk.Now()) {
		t.Fatalf("period start = %v, want %v", active.CurrentPeriodStart, clk.Now())
	}
	wantEnd := clk.Now().AddDate(0, 1, 0)
	if active.CurrentPeriodEnd == nil || !active.CurrentPeriodEnd.Equal(wantEnd) {
		t.Fatalf("period end = %v, want %v", active.CurrentPeriodEnd, wantEnd)
	}

	events := repo.eventTypes(sub.ID)
	if len(events) != 2 || events[1] != EventActivated {
		t.Fatalf("events = %#v, want [created activated]", events)
	}
}

func TestActivate_IsIdempotent(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, nil)
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 11, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	first, err := svc.Activate(ctx, sub.ID, "payment verified")
	if err != nil {
		t.Fatalf("first Activate() error = %v", err)
	}
	// A replayed webhook must not move the period end.
	second, err := svc.Activate(ctx, sub.ID, "payment verified")
	if err != nil {
		t.Fatalf("second Activate() error = %v", err)
	}
	if !second.CurrentPeriodEnd.Equal(*first.CurrentPeriodEnd) {
		t.Fatalf("period end moved on replay: %v -> %v", first.CurrentPeriodEnd, second.CurrentPeriodEnd)
	}
	if got := len(repo.eventTypes(sub.ID)); got != 2 {
		t.Fatalf("expected 2 events after idempotent replay, got %d", got)
	}
}

func TestTransition_RejectsTerminalStates(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, nil)
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 21, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	if _, err := svc.Activate(ctx, sub.ID, "paid"); err != nil {
		t.Fatalf("Activate() error = %v", err)
	}
	if _, err := svc.Expire(ctx, sub.ID, "manual expiry"); err != nil {
		t.Fatalf("Expire() error = %v", err)
	}

	// An expired subscription must not be resurrected by a stale payment event.
	if _, err := svc.Activate(ctx, sub.ID, "late webhook"); !apperrors.Is(err, apperrors.CodeConflict) {
		t.Fatalf("expected conflict reactivating expired subscription, got %v", err)
	}
}

func TestRenew_ExtendsFromCurrentPeriodEnd(t *testing.T) {
	t.Parallel()

	svc, repo, clk := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, nil)
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 33, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	active, err := svc.Activate(ctx, sub.ID, "paid")
	if err != nil {
		t.Fatalf("Activate() error = %v", err)
	}
	firstEnd := *active.CurrentPeriodEnd

	// Renew while still inside the period: the new period starts where the old
	// one ends so no paid time is lost.
	renewed, err := svc.Renew(ctx, sub.ID, "renewal paid")
	if err != nil {
		t.Fatalf("Renew() error = %v", err)
	}
	if !renewed.CurrentPeriodStart.Equal(firstEnd) {
		t.Fatalf("renewed start = %v, want %v", renewed.CurrentPeriodStart, firstEnd)
	}
	wantEnd := firstEnd.AddDate(0, 1, 0)
	if !renewed.CurrentPeriodEnd.Equal(wantEnd) {
		t.Fatalf("renewed end = %v, want %v", renewed.CurrentPeriodEnd, wantEnd)
	}

	// Renewing after the paid period has elapsed starts a fresh period at "now".
	// After the two renewals above the paid period runs to 1 May, so advance past
	// it to exercise the "nothing left to burn" branch.
	clk.Advance(70 * 24 * time.Hour)
	renewedAgain, err := svc.Renew(ctx, sub.ID, "renewal paid late")
	if err != nil {
		t.Fatalf("second Renew() error = %v", err)
	}
	if !renewedAgain.CurrentPeriodStart.Equal(clk.Now()) {
		t.Fatalf("late renewal start = %v, want %v", renewedAgain.CurrentPeriodStart, clk.Now())
	}
}

func TestCancel_SchedulesCancellationAndKeepsAccess(t *testing.T) {
	t.Parallel()

	svc, repo, clk := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, nil)
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 44, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	if _, err := svc.Activate(ctx, sub.ID, "paid"); err != nil {
		t.Fatalf("Activate() error = %v", err)
	}

	canceled, err := svc.Cancel(ctx, sub.ID, "user request")
	if err != nil {
		t.Fatalf("Cancel() error = %v", err)
	}
	if !canceled.CancelAtPeriodEnd {
		t.Fatal("expected cancel_at_period_end")
	}
	if canceled.Status != StatusActive {
		t.Fatalf("status = %q, want active until period end", canceled.Status)
	}

	// Access is still granted before the period ends.
	entitlements, err := svc.EntitlementsFor(ctx, 44)
	if err != nil {
		t.Fatalf("EntitlementsFor() error = %v", err)
	}
	if entitlements.Status != StatusActive {
		t.Fatalf("entitlements status = %q, want active", entitlements.Status)
	}

	// Cancelling twice is harmless.
	if _, err := svc.Cancel(ctx, sub.ID, "user request"); err != nil {
		t.Fatalf("second Cancel() error = %v", err)
	}

	// After the period ends, the sweep expires it.
	clk.Advance(40 * 24 * time.Hour)
	affected, err := svc.RunExpirySweep(ctx, 100)
	if err != nil {
		t.Fatalf("RunExpirySweep() error = %v", err)
	}
	if affected != 1 {
		t.Fatalf("affected = %d, want 1", affected)
	}
	if got := repo.subscriptionSnapshot(sub.ID).Status; got != StatusExpired {
		t.Fatalf("status after sweep = %q, want expired", got)
	}
}

func TestEntitlements_FreeTierWithoutSubscription(t *testing.T) {
	t.Parallel()

	svc, _, _ := newTestService(t)
	ctx := context.Background()

	entitlements, err := svc.EntitlementsFor(ctx, 99)
	if err != nil {
		t.Fatalf("EntitlementsFor() error = %v", err)
	}
	if entitlements.Status != "free" {
		t.Fatalf("status = %q, want free", entitlements.Status)
	}
	if got, ok := entitlements.Limit(EntitlementAIQuestionsPerDay); !ok || got != 3 {
		t.Fatalf("free ai quota = %d (ok=%v), want 3", got, ok)
	}
	if entitlements.Can(EntitlementChannelAccess) {
		t.Fatal("free tier must not grant channel access")
	}
}

func TestEntitlements_FromPlanNotPlanCode(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, map[string]string{
		EntitlementAIQuestionsPerDay: `20`,
		EntitlementChannelAccess:     `true`,
		EntitlementGradeScope:        `[10,11,12]`,
	})
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 55, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	// Pending access is not active access.
	pendingEntitlements, err := svc.EntitlementsFor(ctx, 55)
	if err != nil {
		t.Fatalf("EntitlementsFor(pending) error = %v", err)
	}
	if pendingEntitlements.Status != "free" {
		t.Fatalf("pending status = %q, want free", pendingEntitlements.Status)
	}

	if _, err := svc.Activate(ctx, sub.ID, "paid"); err != nil {
		t.Fatalf("Activate() error = %v", err)
	}
	active, err := svc.EntitlementsFor(ctx, 55)
	if err != nil {
		t.Fatalf("EntitlementsFor(active) error = %v", err)
	}
	if got, _ := active.Limit(EntitlementAIQuestionsPerDay); got != 20 {
		t.Fatalf("quota = %d, want 20", got)
	}
	if !active.Can(EntitlementChannelAccess) {
		t.Fatal("active plan must grant channel access")
	}
	if active.Scopes[EntitlementGradeScope] == nil {
		t.Fatal("expected the grade scope to be exposed")
	}
}

func TestEntitlements_CacheIsPurgedOnChange(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, map[string]string{
		EntitlementAIQuestionsPerDay: `20`,
	})
	ctx := context.Background()

	// Prime the cache with the free tier.
	if _, err := svc.EntitlementsFor(ctx, 66); err != nil {
		t.Fatalf("EntitlementsFor() error = %v", err)
	}

	sub, err := svc.EnsurePending(ctx, 66, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	if _, err := svc.Activate(ctx, sub.ID, "paid"); err != nil {
		t.Fatalf("Activate() error = %v", err)
	}

	entitlements, err := svc.EntitlementsFor(ctx, 66)
	if err != nil {
		t.Fatalf("EntitlementsFor() error = %v", err)
	}
	if got, _ := entitlements.Limit(EntitlementAIQuestionsPerDay); got != 20 {
		t.Fatalf("quota = %d, want 20 (cache must be invalidated)", got)
	}
}

func TestCanAndLimit(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, map[string]string{
		EntitlementChannelAccess:     `true`,
		EntitlementAIQuestionsPerDay: `15`,
	})
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 77, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	can, err := svc.Can(ctx, 77, EntitlementChannelAccess)
	if err != nil {
		t.Fatalf("Can() error = %v", err)
	}
	if can {
		t.Fatal("pending subscription must not grant access")
	}

	if _, err := svc.Activate(ctx, sub.ID, "paid"); err != nil {
		t.Fatalf("Activate() error = %v", err)
	}
	can, err = svc.Can(ctx, 77, EntitlementChannelAccess)
	if err != nil {
		t.Fatalf("Can() error = %v", err)
	}
	if !can {
		t.Fatal("active subscription must grant channel access")
	}
	limit, err := svc.Limit(ctx, 77, EntitlementAIQuestionsPerDay)
	if err != nil {
		t.Fatalf("Limit() error = %v", err)
	}
	if limit != 15 {
		t.Fatalf("limit = %d, want 15", limit)
	}
}

func TestRunExpirySweep_ExpiresPastDueAfterGrace(t *testing.T) {
	t.Parallel()

	svc, repo, clk := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, nil)
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 88, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	if _, err := svc.Activate(ctx, sub.ID, "paid"); err != nil {
		t.Fatalf("Activate() error = %v", err)
	}
	graceUntil := clk.Now().Add(3 * 24 * time.Hour)
	if _, err := svc.MarkPastDue(ctx, sub.ID, graceUntil); err != nil {
		t.Fatalf("MarkPastDue() error = %v", err)
	}

	// Inside the grace window access continues.
	entitlements, err := svc.EntitlementsFor(ctx, 88)
	if err != nil {
		t.Fatalf("EntitlementsFor() error = %v", err)
	}
	if entitlements.Status != StatusPastDue {
		t.Fatalf("status = %q, want past_due", entitlements.Status)
	}

	// After grace, the sweep expires it.
	clk.Advance(4 * 24 * time.Hour)
	affected, err := svc.RunExpirySweep(ctx, 100)
	if err != nil {
		t.Fatalf("RunExpirySweep() error = %v", err)
	}
	if affected != 1 {
		t.Fatalf("affected = %d, want 1", affected)
	}
	if got := repo.subscriptionSnapshot(sub.ID).Status; got != StatusExpired {
		t.Fatalf("status = %q, want expired", got)
	}
}

func TestAdminActivate_RequiresReason(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	plan, price := repo.seedPlan("pro", 500, IntervalMonth, nil)
	ctx := context.Background()

	sub, err := svc.EnsurePending(ctx, 101, plan.ID, price.ID)
	if err != nil {
		t.Fatalf("EnsurePending() error = %v", err)
	}
	if _, err := svc.AdminActivate(ctx, sub.ID, ""); !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("expected validation error for missing reason, got %v", err)
	}
	activated, err := svc.AdminActivate(ctx, sub.ID, "bank transfer confirmed by support")
	if err != nil {
		t.Fatalf("AdminActivate() error = %v", err)
	}
	if activated.Status != StatusActive {
		t.Fatalf("status = %q, want active", activated.Status)
	}
	events := repo.eventTypes(sub.ID)
	if events[len(events)-1] != EventManuallyActivated {
		t.Fatalf("last event = %q, want manually_activated", events[len(events)-1])
	}
}

func TestListPlans_ReturnsPricesAndEntitlements(t *testing.T) {
	t.Parallel()

	svc, repo, _ := newTestService(t)
	repo.seedPlan("pro", 500, IntervalMonth, map[string]string{
		EntitlementAIQuestionsPerDay: `20`,
	})
	repo.seedPlan("max", 1500, IntervalYear, nil)

	plans, prices, entitlements, err := svc.ListPlans(context.Background())
	if err != nil {
		t.Fatalf("ListPlans() error = %v", err)
	}
	if len(plans) != 2 {
		t.Fatalf("plans = %d, want 2", len(plans))
	}
	if len(prices) != 2 {
		t.Fatalf("prices = %d, want 2", len(prices))
	}
	if len(entitlements) != 2 {
		t.Fatalf("entitlements = %d, want 2", len(entitlements))
	}

	resources := ToPlanResources(plans, prices, entitlements)
	for _, resource := range resources {
		if len(resource.Prices) != 1 {
			t.Fatalf("plan %q has %d prices, want 1", resource.Code, len(resource.Prices))
		}
	}
}

func TestAddInterval_HandlesMonthEnds(t *testing.T) {
	t.Parallel()

	start := time.Date(2026, 1, 31, 0, 0, 0, 0, time.UTC)
	// AddDate normalizes 31 Feb to early March, which is the intended semantics
	// for a monthly period boundary (no day is skipped).
	got := addInterval(start, IntervalMonth, 1)
	if got.Month() != time.March {
		t.Fatalf("addInterval(month) = %v, want a March date", got)
	}
	if quarter := addInterval(start, IntervalQuarter, 1); quarter.Month() != time.May {
		t.Fatalf("addInterval(quarter) = %v", quarter)
	}
	if year := addInterval(start, IntervalYear, 1); year.Year() != 2027 {
		t.Fatalf("addInterval(year) = %v", year)
	}
}

func TestGrantsAccessAt_GraceWindow(t *testing.T) {
	t.Parallel()

	end := testNow
	grace := testNow.Add(72 * time.Hour)
	sub := &Subscription{Status: StatusPastDue, CurrentPeriodEnd: &end, GraceUntil: &grace}

	if !sub.GrantsAccessAt(testNow.Add(24 * time.Hour)) {
		t.Fatal("access must continue inside the grace window")
	}
	if sub.GrantsAccessAt(testNow.Add(96 * time.Hour)) {
		t.Fatal("access must stop after the grace window")
	}
	sub.Status = StatusPending
	if sub.GrantsAccessAt(testNow) {
		t.Fatal("pending subscription must not grant access")
	}
}
