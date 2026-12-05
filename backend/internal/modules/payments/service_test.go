package payments

import (
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/internal/platform/logger"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

var testNow = time.Date(2026, 4, 1, 8, 0, 0, 0, time.UTC)

// testGateway is a fake adapter defined in this file so the service tests can
// control charge/webhook behaviour precisely.
type testGateway struct {
	provider  string
	reu       string
	amount    int64
	currency  string
	paid      bool
	failed    bool
	verifyErr error
	refunds   []RefundInput
}

func (g *testGateway) Name() string { return g.provider }

func (g *testGateway) CreateCharge(_ context.Context, in ChargeInput) (ChargeResult, error) {
	g.amount = in.AmountMinor
	g.currency = in.Currency
	if g.reu == "" {
		g.reu = "reu-1"
	}
	return ChargeResult{
		ProviderRef: g.reu,
		PaymentURL:  "https://sandbox.invalid/pay",
		QRPayload:   "000201payload",
		Method:      "qr",
		ExpiresAt:   testNow.Add(30 * time.Minute),
		Raw:         []byte(`{"provider_ref":"` + g.reu + `"}`),
	}, nil
}

func (g *testGateway) GetCharge(_ context.Context, providerReu string) (ChargeStatus, error) {
	paidAt := testNow
	return ChargeStatus{
		ProviderRef: providerReu,
		Paid:        g.paid,
		Failed:      g.failed,
		AmountMinor: g.amount,
		Currency:    g.currency,
		PaidAt:      &paidAt,
	}, nil
}

func (g *testGateway) VerifyWebhook(_ http.Header, body []byte) (WebhookEvent, error) {
	if g.verifyErr != nil {
		return WebhookEvent{}, g.verifyErr
	}
	return WebhookEvent{
		EventID:     "evt-" + g.reu,
		ProviderRef: g.reu,
		Paid:        g.paid,
		Failed:      g.failed,
		AmountMinor: g.amount,
		Currency:    g.currency,
	}, nil
}

func (g *testGateway) Refund(_ context.Context, in RefundInput) (RefundResult, error) {
	g.refunds = append(g.refunds, in)
	return RefundResult{ProviderRef: "refund-" + in.ProviderRef, Succeeded: true}, nil
}

func newTestService(t *testing.T, amountMinor int64) (Service, *fakeRepository, *testGateway, *recordingPaidHandler, *fakeJobs) {
	t.Helper()
	repo := newFakeRepository()
	gateway := &testGateway{provider: "fake", amount: amountMinor, currency: "USD"}
	registry := NewRegistry([]Gateway{gateway})
	handler := &recordingPaidHandler{}
	jobs := &fakeJobs{}
	svc := NewService(
		repo,
		fakeTransactor{repo: repo},
		registry,
		fakeQuotes{amountMinor: amountMinor, currency: "USD", planID: 1, active: true},
		handler,
		jobs,
		idgen.New(),
		clock.NewFake(testNow),
		logger.Discard(),
		30*time.Minute,
	)
	return svc, repo, gateway, handler, jobs
}

func TestCreateCheckout_UsesBackendPriceNotClientInput(t *testing.T) {
	t.Parallel()

	svc, repo, gateway, _, _ := newTestService(t, 500)
	ctx := context.Background()

	result, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 1, PlanPriceID: 10})
	if err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}
	if result.Order.AmountMinor != 500 {
		t.Fatalf("amount = %d, want 500 from the backend quote", result.Order.AmountMinor)
	}
	if result.Order.Currency != "USD" {
		t.Fatalf("currency = %q", result.Order.Currency)
	}
	if gateway.amount != 500 {
		t.Fatalf("gateway charged %d, want 500", gateway.amount)
	}
	if result.Charge.QRPayload == "" {
		t.Fatal("expected a QR payload for the checkout screen")
	}

	payments, err := repo.FindPaymentsByOrder(ctx, result.Order.ID)
	if err != nil {
		t.Fatalf("FindPaymentsByOrder() error = %v", err)
	}
	if len(payments) != 1 {
		t.Fatalf("payments = %d, want 1", len(payments))
	}
	if payments[0].ProviderRef != "reu-1" {
		t.Fatalf("provider reu = %q", payments[0].ProviderRef)
	}
}

func TestCreateCheckout_IdempotencyKeyReusesOrder(t *testing.T) {
	t.Parallel()

	svc, _, _, _, _ := newTestService(t, 500)
	ctx := context.Background()

	in := CreateOrderInput{UserID: 7, PlanPriceID: 10, IdempotencyKey: "checkout-abc"}
	first, err := svc.CreateCheckout(ctx, in)
	if err != nil {
		t.Fatalf("first CreateCheckout() error = %v", err)
	}
	second, err := svc.CreateCheckout(ctx, in)
	if err != nil {
		t.Fatalf("second CreateCheckout() error = %v", err)
	}
	if first.Order.PublicID != second.Order.PublicID {
		t.Fatalf("retry created a second order: %s vs %s", first.Order.PublicID, second.Order.PublicID)
	}
	if !second.Reused {
		t.Fatal("expected the retry to be marked reused")
	}
}

func TestCreateCheckout_RejectsInactivePrice(t *testing.T) {
	t.Parallel()

	repo := newFakeRepository()
	gateway := &testGateway{provider: "fake", amount: 500, currency: "USD"}
	svc := NewService(
		repo, fakeTransactor{repo: repo}, NewRegistry([]Gateway{gateway}),
		fakeQuotes{amountMinor: 500, currency: "USD", planID: 1, active: false},
		&recordingPaidHandler{}, &fakeJobs{}, idgen.New(), clock.NewFake(testNow), logger.Discard(),
		30*time.Minute,
	)

	_, err := svc.CreateCheckout(context.Background(), CreateOrderInput{UserID: 1, PlanPriceID: 10})
	if !apperrors.Is(err, apperrors.CodeConflict) {
		t.Fatalf("expected conflict for inactive price, got %v", err)
	}
}

func TestWebhook_IsIdempotent(t *testing.T) {
	t.Parallel()

	svc, _, gateway, handler, jobs := newTestService(t, 500)
	ctx := context.Background()

	checkout, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 2, PlanPriceID: 10})
	if err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}
	gateway.paid = true

	header, body := signedWebhook("evt-1", gateway.reu, "paid", 500, "USD")
	record, err := svc.HandleWebhook(ctx, WebhookInput{
		Provider:       "fake",
		Headers:        map[string][]string(header),
		Body:           body,
		SignatureValid: true,
	})
	if err != nil {
		t.Fatalf("HandleWebhook() error = %v", err)
	}
	if len(jobs.jobs) != 1 {
		t.Fatalf("enqueued %d jobs, want 1", len(jobs.jobs))
	}

	if err := svc.ProcessWebhookEvent(ctx, record.ID); err != nil {
		t.Fatalf("ProcessWebhookEvent() error = %v", err)
	}
	if handler.count() != 1 {
		t.Fatalf("HandleOrderPaid calls = %d, want 1", handler.count())
	}

	// A replayed delivery of the same event must not activate twice.
	replay, err := svc.HandleWebhook(ctx, WebhookInput{
		Provider: "fake", Headers: map[string][]string(header), Body: body, SignatureValid: true,
	})
	if err != nil {
		t.Fatalf("replayed HandleWebhook() error = %v", err)
	}
	if replay.ID != record.ID {
		t.Fatalf("replay created a new webhook row: %d vs %d", replay.ID, record.ID)
	}
	if err := svc.ProcessWebhookEvent(ctx, replay.ID); err != nil {
		t.Fatalf("replayed ProcessWebhookEvent() error = %v", err)
	}
	if handler.count() != 1 {
		t.Fatalf("replay activated the subscription again: %d calls", handler.count())
	}

	order, _, err := svc.OrderForUser(ctx, checkout.Order.PublicID, 2)
	if err != nil {
		t.Fatalf("OrderForUser() error = %v", err)
	}
	if order.Status != OrderPaid {
		t.Fatalf("order status = %q, want paid", order.Status)
	}
}

func TestWebhook_RejectsAmountMismatch(t *testing.T) {
	t.Parallel()

	svc, _, gateway, handler, _ := newTestService(t, 500)
	ctx := context.Background()

	if _, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 3, PlanPriceID: 10}); err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}

	// The gateway claims a smaller amount than the order: never activate.
	gateway.paid = true
	gateway.amount = 100
	header, body := signedWebhook("evt-short", gateway.reu, "paid", 100, "USD")
	record, err := svc.HandleWebhook(ctx, WebhookInput{
		Provider: "fake", Headers: map[string][]string(header), Body: body,
	})
	if err != nil {
		t.Fatalf("HandleWebhook() error = %v", err)
	}
	if err := svc.ProcessWebhookEvent(ctx, record.ID); err == nil {
		t.Fatal("expected amount mismatch to fail processing")
	}
	if handler.count() != 0 {
		t.Fatalf("subscription activated despite a short payment: %d", handler.count())
	}
}

func TestWebhook_InvalidSignatureIsStoredButIgnored(t *testing.T) {
	t.Parallel()

	svc, _, gateway, handler, _ := newTestService(t, 500)
	ctx := context.Background()

	if _, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 4, PlanPriceID: 10}); err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}
	gateway.paid = true
	gateway.verifyErr = apperrors.Unauthorized("bad signature")

	_, body := signedWebhook("evt-bad", gateway.reu, "paid", 500, "USD")
	_, err := svc.HandleWebhook(ctx, WebhookInput{Provider: "fake", Body: body})
	if !apperrors.Is(err, apperrors.CodeUnauthorized) {
		t.Fatalf("expected unauthorized, got %v", err)
	}
	if handler.count() != 0 {
		t.Fatal("an unverified webhook must never activate a subscription")
	}
}

func TestReconcile_CatchesMissedWebhook(t *testing.T) {
	t.Parallel()

	svc, _, gateway, handler, _ := newTestService(t, 500)
	ctx := context.Background()

	checkout, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 5, PlanPriceID: 10})
	if err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}
	// The student paid but the webhook was lost.
	gateway.paid = true

	updated, err := svc.Reconcile(ctx, 100)
	if err != nil {
		t.Fatalf("Reconcile() error = %v", err)
	}
	if updated != 1 {
		t.Fatalf("reconciled %d orders, want 1", updated)
	}
	if handler.count() != 1 {
		t.Fatalf("HandleOrderPaid calls = %d, want 1", handler.count())
	}

	order, _, err := svc.OrderForUser(ctx, checkout.Order.PublicID, 5)
	if err != nil {
		t.Fatalf("OrderForUser() error = %v", err)
	}
	if order.Status != OrderPaid {
		t.Fatalf("order status = %q, want paid", order.Status)
	}
}

func TestOrderForUser_HidesOtherUsersOrders(t *testing.T) {
	t.Parallel()

	svc, _, _, _, _ := newTestService(t, 500)
	ctx := context.Background()

	checkout, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 6, PlanPriceID: 10})
	if err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}
	if _, _, err := svc.OrderForUser(ctx, checkout.Order.PublicID, 999); !apperrors.Is(err, apperrors.CodeNotFound) {
		t.Fatalf("expected not found for another user's order, got %v", err)
	}
}

func TestAdminRefund_RequiresReasonAndValidAmount(t *testing.T) {
	t.Parallel()

	svc, _, gateway, _, _ := newTestService(t, 500)
	ctx := context.Background()

	checkout, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 8, PlanPriceID: 10})
	if err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}
	gateway.paid = true
	header, body := signedWebhook("evt-refund", gateway.reu, "paid", 500, "USD")
	record, err := svc.HandleWebhook(ctx, WebhookInput{Provider: "fake", Headers: map[string][]string(header), Body: body})
	if err != nil {
		t.Fatalf("HandleWebhook() error = %v", err)
	}
	if err := svc.ProcessWebhookEvent(ctx, record.ID); err != nil {
		t.Fatalf("ProcessWebhookEvent() error = %v", err)
	}

	if _, err := svc.AdminRefund(ctx, checkout.Order.PublicID, 500, ""); !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("expected validation error for missing reason, got %v", err)
	}
	if _, err := svc.AdminRefund(ctx, checkout.Order.PublicID, 0, "duplicate charge"); !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("expected validation error for zero amount, got %v", err)
	}
	if _, err := svc.AdminRefund(ctx, checkout.Order.PublicID, 501, "too much"); !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("expected validation error for over-refund, got %v", err)
	}

	refund, err := svc.AdminRefund(ctx, checkout.Order.PublicID, 500, "duplicate charge")
	if err != nil {
		t.Fatalf("AdminRefund() error = %v", err)
	}
	if refund.Status != RefundSucceeded {
		t.Fatalf("refund status = %q, want succeeded", refund.Status)
	}
	if len(gateway.refunds) != 1 || gateway.refunds[0].AmountMinor != 500 {
		t.Fatalf("gateway refunds = %#v", gateway.refunds)
	}

	// A second full refund must be rejected: nothing is left to refund.
	if _, err := svc.AdminRefund(ctx, checkout.Order.PublicID, 100, "second attempt"); !apperrors.Is(err, apperrors.CodeConflict) {
		t.Fatalf("expected conflict on refund of a refunded order, got %v", err)
	}
}

func TestExpireStaleOrders(t *testing.T) {
	t.Parallel()

	repo := newFakeRepository()
	gateway := &testGateway{provider: "fake", amount: 500, currency: "USD"}
	clk := clock.NewFake(testNow)
	svc := NewService(
		repo, fakeTransactor{repo: repo}, NewRegistry([]Gateway{gateway}),
		fakeQuotes{amountMinor: 500, currency: "USD", planID: 1, active: true},
		&recordingPaidHandler{}, &fakeJobs{}, idgen.New(), clk, logger.Discard(),
		30*time.Minute,
	)
	ctx := context.Background()

	checkout, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 9, PlanPriceID: 10})
	if err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}

	// Inside the TTL nothing expires.
	if expired, err := svc.ExpireStaleOrders(ctx, 10); err != nil || expired != 0 {
		t.Fatalf("ExpireStaleOrders() = %d, %v; want 0, nil", expired, err)
	}

	clk.Advance(31 * time.Minute)
	expired, err := svc.ExpireStaleOrders(ctx, 10)
	if err != nil {
		t.Fatalf("ExpireStaleOrders() error = %v", err)
	}
	if expired != 1 {
		t.Fatalf("expired %d orders, want 1", expired)
	}
	order, _, err := svc.OrderForUser(ctx, checkout.Order.PublicID, 9)
	if err != nil {
		t.Fatalf("OrderForUser() error = %v", err)
	}
	if order.Status != OrderExpired {
		t.Fatalf("order status = %q, want expired", order.Status)
	}
}

func TestCancelOrder_RefusesPaidOrder(t *testing.T) {
	t.Parallel()

	svc, _, gateway, _, _ := newTestService(t, 500)
	ctx := context.Background()

	checkout, err := svc.CreateCheckout(ctx, CreateOrderInput{UserID: 10, PlanPriceID: 10})
	if err != nil {
		t.Fatalf("CreateCheckout() error = %v", err)
	}
	gateway.paid = true
	header, body := signedWebhook("evt-cancel", gateway.reu, "paid", 500, "USD")
	record, err := svc.HandleWebhook(ctx, WebhookInput{Provider: "fake", Headers: map[string][]string(header), Body: body})
	if err != nil {
		t.Fatalf("HandleWebhook() error = %v", err)
	}
	if err := svc.ProcessWebhookEvent(ctx, record.ID); err != nil {
		t.Fatalf("ProcessWebhookEvent() error = %v", err)
	}

	if err := svc.CancelOrder(ctx, checkout.Order.PublicID, 10); !apperrors.Is(err, apperrors.CodeConflict) {
		t.Fatalf("expected conflict cancelling a paid order, got %v", err)
	}
}

func TestRegistry_UnknownProvider(t *testing.T) {
	t.Parallel()

	registry := NewRegistry([]Gateway{&testGateway{provider: "khqr"}})
	if _, err := registry.Get("stripe"); err == nil {
		t.Fatal("expected an error for an unconfigured provider")
	}
	if names := registry.Names(); len(names) != 1 || names[0] != "khqr" {
		t.Fatalf("Names() = %#v", names)
	}
	defaultGateway, err := registry.Default()
	if err != nil {
		t.Fatalf("Default() error = %v", err)
	}
	if defaultGateway.Name() != "khqr" {
		t.Fatalf("Default() = %q", defaultGateway.Name())
	}
}

var _ = queue.JobPaymentWebhook
