package payments

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/platform/db"
	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
	"github.com/Jame2026/ScholarBot/internal/support/money"
)

// OrderExpiry is how long a checkout intent stays payable.
type OrderExpiry = time.Duration

// CreateOrderInput is a checkout request. The backend derives the amount from
// plan_prices: the client never sends a price.
type CreateOrderInput struct {
	UserID         int64
	PlanPriceID    int64
	Provider       string
	Method         string
	ReturnURL      string
	IdempotencyKey string
}

// CheckoutResult is what the checkout screen renders.
type CheckoutResult struct {
	Order      *Order
	Charge     ChargeResult
	Provider   string
	Reused     bool
}

// WebhookInput is a raw gateway callback received by the API.
type WebhookInput struct {
	Provider string
	Headers  map[string][]string
	Body     []byte
	// SignatureValid is set by the middleware after HMAC verification. An
	// unverified payload is stored for audit but never acted upon.
	SignatureValid bool
}

// PendingOrder is returned by the reconciliation sweep.
type PendingOrder struct {
	Order   Order
	Payment *Payment
}

// PaidEvent is emitted when an order becomes paid, so billing can activate the
// subscription without the payments module depending on billing.
type PaidEvent struct {
	OrderID        int64
	OrderPublicID  string
	UserID         int64
	SubscriptionID *int64
	PlanPriceID    int64
	AmountMinor    int64
	Currency       string
	PaymentID      int64
	Provider       string
	ProviderRef    string
}

// PaidHandler reacts to a paid order. billing implements it; the payments module
// only knows this tiny interface.
type PaidHandler interface {
	HandleOrderPaid(ctx context.Context, event PaidEvent) error
}

// Service is the payments use-case boundary.
type Service interface {
	CreateCheckout(ctx context.Context, in CreateOrderInput) (*CheckoutResult, error)
	OrderForUser(ctx context.Context, orderPublicID string, userID int64) (*Order, []Payment, error)
	AdminOrder(ctx context.Context, orderPublicID string) (*Order, []Payment, []Refund, error)
	CancelOrder(ctx context.Context, orderPublicID string, userID int64) error
	AdminRefund(ctx context.Context, orderPublicID string, amountMinor int64, reason string) (*Refund, error)
	HandleWebhook(ctx context.Context, in WebhookInput) (*WebhookEventRecord, error)
	ProcessWebhookEvent(ctx context.Context, eventRecordID int64) error
	// ProcessPendingWebhooks drains webhook rows whose queued processing was lost.
	ProcessPendingWebhooks(ctx context.Context, limit int) (int, error)
	Reconcile(ctx context.Context, limit int) (int, error)
	ExpireStaleOrders(ctx context.Context, limit int) (int, error)
	ListOrders(ctx context.Context, filter OrderFilter) ([]Order, int64, error)
	Stats(ctx context.Context) (PaymentStats, error)
	Providers() []string
}

// PaymentStats feeds the admin overview.
type PaymentStats struct {
	PaidOrders           int64 `json:"paid_orders"`
	AwaitingPayment      int64 `json:"awaiting_payment_orders"`
	ExpiredOrders        int64 `json:"expired_orders"`
	UnprocessedWebhooks  int64 `json:"unprocessed_webhooks"`
}

// NewService wires the payments service.
func NewService(
	repo Repository,
	transactor Transactor,
	gateways GatewayRegistry,
	quotes PriceQuoteProvider,
	paid PaidHandler,
	jobs queue.Queue,
	ids idgen.Generator,
	clk clock.Clock,
	log *slog.Logger,
	orderTTL time.Duration,
) Service {
	if log == nil {
		log = slog.Default()
	}
	return &service{
		repo:       repo,
		tx:         transactor,
		gateways:   gateways,
		quotes:     quotes,
		paid:       paid,
		jobs:       jobs,
		ids:        ids,
		clock:      clk,
		log:        log,
		orderTTL:   orderTTL,
	}
}

// PriceQuoteProvider resolves the authoritative price for a plan price id.
// billing implements it; payments never reads the billing tables directly.
type PriceQuoteProvider interface {
	QuotePrice(ctx context.Context, planPriceID int64) (amountMinor int64, currency string, planID int64, active bool, err error)
}

// Transactor runs a unit of work against a repository bound to one transaction.
type Transactor interface {
	Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error
}

// GormTransactor adapts a *gorm.DB to the Transactor contract, so transaction
// ownership stays in the service layer.
type GormTransactor struct {
	DB   *gorm.DB
	Repo Repository
}

// Transact runs fn in a database transaction, passing a transaction-bound
// repository. Without a database (unit tests) it runs inline.
func (t GormTransactor) Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error {
	if t.DB == nil {
		return fn(ctx, t.Repo)
	}
	return db.InTx(ctx, t.DB, func(tx *gorm.DB) error {
		return fn(ctx, t.Repo.WithTx(tx))
	})
}

type service struct {
	repo     Repository
	tx       Transactor
	gateways GatewayRegistry
	quotes   PriceQuoteProvider
	paid     PaidHandler
	jobs     queue.Queue
	ids      idgen.Generator
	clock    clock.Clock
	log      *slog.Logger
	orderTTL time.Duration
}

// CreateCheckout creates (or reuses) an order and asks the gateway for a charge.
// The amount always comes from the backend price, and the same Idempotency-Key
// returns the same order so a retried tap cannot create two charges.
func (s *service) CreateCheckout(ctx context.Context, in CreateOrderInput) (*CheckoutResult, error) {
	if in.UserID <= 0 || in.PlanPriceID <= 0 {
		return nil, apperrors.Validation("user and plan price are required")
	}

	if in.IdempotencyKey != "" {
		existing, err := s.repo.FindOrderByIdempotencyKey(ctx, in.UserID, in.IdempotencyKey)
		if err == nil {
			payments, payErr := s.repo.FindPaymentsByOrder(ctx, existing.ID)
			if payErr != nil {
				return nil, payErr
			}
			return s.resumeCheckout(ctx, existing, payments), nil
		}
		if !apperrors.Is(err, apperrors.CodeNotFound) {
			return nil, err
		}
	}

	amountMinor, currency, _, active, err := s.quotes.QuotePrice(ctx, in.PlanPriceID)
	if err != nil {
		return nil, err
	}
	if !active {
		return nil, apperrors.Conflict("this plan price is no longer available")
	}
	if amountMinor < 0 {
		return nil, apperrors.InternalMsg("negative price for plan price %d", in.PlanPriceID)
	}

	gateway, err := s.resolveGateway(in.Provider)
	if err != nil {
		return nil, err
	}

	now := s.clock.Now()
	order := &Order{
		PublicID:    s.ids.New(),
		UserID:      in.UserID,
		PlanPriceID: in.PlanPriceID,
		Currency:    currency,
		AmountMinor: amountMinor,
		Status:      OrderCreated,
		ExpiresAt:   now.Add(s.orderTTL),
	}
	if in.IdempotencyKey != "" {
		key := in.IdempotencyKey
		order.IdempotencyKey = &key
	}
	if err := s.repo.CreateOrder(ctx, order); err != nil {
		return nil, err
	}

	charge, err := gateway.CreateCharge(ctx, ChargeInput{
		OrderPublicID:  order.PublicID,
		AmountMinor:    order.AmountMinor,
		Currency:       order.Currency,
		Description:    "ScholarBot subscription",
		Method:         in.Method,
		ReturnURL:      in.ReturnURL,
		IdempotencyKey: in.IdempotencyKey,
		Metadata:       map[string]string{"order_public_id": order.PublicID},
	})
	if err != nil {
		// The order stays open so the user can retry without being charged twice:
		// no gateway charge was created.
		s.log.ErrorContext(ctx, "payments: gateway charge failed",
			slog.String("order_public_id", order.PublicID),
			slog.String("provider", gateway.Name()),
			slog.String("error", err.Error()),
		)
		return nil, err
	}

	payment := &Payment{
		OrderID:     order.ID,
		Provider:    gateway.Name(),
		ProviderRef: charge.ProviderRef,
		Currency:    order.Currency,
		AmountMinor: order.AmountMinor,
		Status:      PaymentPending,
		RawResponse: string(charge.Raw),
	}
	if charge.Method != "" {
		method := charge.Method
		payment.Method = &method
	}
	if payment.RawResponse == "" {
		payment.RawResponse = "{}"
	}
	if err := s.repo.CreatePayment(ctx, payment); err != nil {
		return nil, err
	}

	order.Status = OrderAwaitingPayment
	if err := s.repo.UpdateOrder(ctx, order); err != nil {
		return nil, err
	}

	s.log.InfoContext(ctx, "payments: checkout created",
		slog.String("order_public_id", order.PublicID),
		slog.String("provider", gateway.Name()),
		slog.Int64("amount_minor", order.AmountMinor),
		slog.String("currency", order.Currency),
	)
	return &CheckoutResult{Order: order, Charge: charge, Provider: gateway.Name()}, nil
}

// resumeCheckout rebuilds a checkout result for an idempotent retry.
func (s *service) resumeCheckout(ctx context.Context, order *Order, payments []Payment) *CheckoutResult {
	result := &CheckoutResult{Order: order, Reused: true}
	if len(payments) > 0 {
		payment := payments[len(payments)-1]
		result.Provider = payment.Provider
		result.Charge = ChargeResult{ProviderRef: payment.ProviderRef}
	}
	if gateway, err := s.gateways.Get(result.Provider); err == nil {
		if status, lookupErr := gateway.GetCharge(ctx, result.Charge.ProviderRef); lookupErr == nil {
			result.Charge.QRPayload = ""
			result.Charge.ExpiresAt = order.ExpiresAt
			_ = status
		}
	}
	return result
}

func (s *service) resolveGateway(provider string) (Gateway, error) {
	if strings.TrimSpace(provider) == "" {
		return s.gateways.Default()
	}
	return s.gateways.Get(provider)
}

// OrderForUser returns an order owned by the user, plus its payments. Another
// user's order is reported as not found so ids cannot be probed.
func (s *service) OrderForUser(ctx context.Context, orderPublicID string, userID int64) (*Order, []Payment, error) {
	order, err := s.repo.FindOrderByPublicID(ctx, orderPublicID)
	if err != nil {
		return nil, nil, err
	}
	if order.UserID != userID {
		return nil, nil, apperrors.NotFound("order not found")
	}
	payments, err := s.repo.FindPaymentsByOrder(ctx, order.ID)
	if err != nil {
		return nil, nil, err
	}
	return order, payments, nil
}

// AdminOrder returns an order with its payments and refunds for staff screens.
func (s *service) AdminOrder(ctx context.Context, orderPublicID string) (*Order, []Payment, []Refund, error) {
	order, err := s.repo.FindOrderByPublicID(ctx, orderPublicID)
	if err != nil {
		return nil, nil, nil, err
	}
	payments, err := s.repo.FindPaymentsByOrder(ctx, order.ID)
	if err != nil {
		return nil, nil, nil, err
	}
	var refunds []Refund
	for _, payment := range payments {
		paymentRefunds, refundErr := s.repo.ListRefundsByPayment(ctx, payment.ID)
		if refundErr != nil {
			return nil, nil, nil, refundErr
		}
		refunds = append(refunds, paymentRefunds...)
	}
	return order, payments, refunds, nil
}

// CancelOrder abandons an unpaid order so the student can start over. A paid
// order can never be cancelled from the client side.
func (s *service) CancelOrder(ctx context.Context, orderPublicID string, userID int64) error {
	order, err := s.repo.FindOrderByPublicID(ctx, orderPublicID)
	if err != nil {
		return err
	}
	if order.UserID != userID {
		return apperrors.NotFound("order not found")
	}
	if order.Status == OrderPaid || order.Status == OrderRefunded {
		return apperrors.Conflict("a paid order cannot be cancelled")
	}
	if order.Status == OrderExpired || order.Status == OrderFailed {
		return nil
	}
	order.Status = OrderExpired
	return s.repo.UpdateOrder(ctx, order)
}

// AdminRefund refunds a paid order through its gateway. The amount is validated
// against the payment, so a refund can never exceed what was captured.
func (s *service) AdminRefund(ctx context.Context, orderPublicID string, amountMinor int64, reason string) (*Refund, error) {
	if strings.TrimSpace(reason) == "" {
		return nil, apperrors.Validation("a reason is required for a refund").WithDetail("reason", "required")
	}
	if amountMinor <= 0 {
		return nil, apperrors.Validation("refund amount must be positive").WithDetail("amount_minor", "must_be_positive")
	}

	order, err := s.repo.FindOrderByPublicID(ctx, orderPublicID)
	if err != nil {
		return nil, err
	}
	if order.Status != OrderPaid && order.Status != OrderRefunded {
		return nil, apperrors.Conflict("only a paid order can be refunded")
	}

	payments, err := s.repo.FindPaymentsByOrder(ctx, order.ID)
	if err != nil {
		return nil, err
	}
	var captured *Payment
	for i := range payments {
		if payments[i].Status == PaymentPaid {
			captured = &payments[i]
			break
		}
	}
	if captured == nil {
		return nil, apperrors.Conflict("no captured payment to refund")
	}

	currency := money.Currency(captured.Currency)
	refundAmount, err := money.New(captured.AmountMinor, currency).Add(money.Zero(currency))
	if err != nil {
		return nil, err
	}
	requested := money.New(amountMinor, currency)
	if requested.Minor() > refundAmount.Minor() {
		return nil, apperrors.Validation("refund exceeds the captured amount").
			WithDetail("captured_minor", refundAmount.Minor())
	}

	// Existing refunds must not exceed what was captured either.
	existing, err := s.repo.ListRefundsByPayment(ctx, captured.ID)
	if err != nil {
		return nil, err
	}
	var alreadyRefunded int64
	for _, prior := range existing {
		if prior.Status == RefundSucceeded || prior.Status == RefundPending {
			alreadyRefunded += prior.AmountMinor
		}
	}
	if alreadyRefunded+amountMinor > captured.AmountMinor {
		return nil, apperrors.Validation("refund exceeds the remaining refundable amount").
			WithDetail("remaining_minor", captured.AmountMinor-alreadyRefunded)
	}

	gateway, err := s.gateways.Get(captured.Provider)
	if err != nil {
		return nil, err
	}

	refund := &Refund{
		PaymentID:   captured.ID,
		AmountMinor: amountMinor,
		Reason:      reason,
		Status:      RefundPending,
	}
	if err := s.repo.CreateRefund(ctx, refund); err != nil {
		return nil, err
	}

	gatewayResult, err := gateway.Refund(ctx, RefundInput{
		ProviderRef: captured.ProviderRef,
		AmountMinor: amountMinor,
		Currency:    captured.Currency,
		Reason:      reason,
	})
	if err != nil {
		refund.Status = RefundFailed
		failure := err.Error()
		_ = failure
		if updateErr := s.repo.UpdateRefund(ctx, refund); updateErr != nil {
			s.log.ErrorContext(ctx, "payments: failed to record failed refund",
				slog.String("error", updateErr.Error()))
		}
		return nil, err
	}

	refund.Status = RefundSucceeded
	if gatewayResult.ProviderRef != "" {
		providerRef := gatewayResult.ProviderRef
		refund.ProviderRef = &providerRef
	}
	if err := s.repo.UpdateRefund(ctx, refund); err != nil {
		return nil, err
	}

	// A full refund terminates the order; a partial refund keeps the paid state
	// so the remaining balance stays refundable.
	if alreadyRefunded+amountMinor >= captured.AmountMinor {
		captured.Status = PaymentRefunded
		if err := s.repo.UpdatePayment(ctx, captured); err != nil {
			return nil, err
		}
		order.Status = OrderRefunded
		if err := s.repo.UpdateOrder(ctx, order); err != nil {
			return nil, err
		}
	}

	s.log.WarnContext(ctx, "payments: refund issued",
		slog.String("order_public_id", order.PublicID),
		slog.Int64("amount_minor", amountMinor),
		slog.String("reason", reason),
	)
	return refund, nil
}

// HandleWebhook verifies, persists and enqueues a gateway callback. It always
// returns fast: signature verification happened in middleware, and the raw
// payload is stored before any side effect so processing is idempotent.
func (s *service) HandleWebhook(ctx context.Context, in WebhookInput) (*WebhookEventRecord, error) {
	gateway, err := s.gateways.Get(in.Provider)
	if err != nil {
		return nil, err
	}

	headers := make(map[string][]string, len(in.Headers))
	for key, values := range in.Headers {
		headers[key] = values
	}
	header := make(http.Header, len(headers))
	for key, values := range headers {
		for _, value := range values {
			header.Add(key, value)
		}
	}

	verified, err := gateway.VerifyWebhook(header, in.Body)
	if err != nil {
		// Persist the rejected payload for audit, then reject the request.
		record := &WebhookEventRecord{
			Provider:       in.Provider,
			EventID:        fmt.Sprintf("rejected-%d", s.clock.Now().UnixNano()),
			SignatureValid: false,
			Payload:        string(in.Body),
			ReceivedAt:     s.clock.Now(),
			ProcessStatus:  WebhookIgnored,
		}
		if createErr := s.repo.CreateWebhookEvent(ctx, record); createErr != nil {
			s.log.ErrorContext(ctx, "payments: failed to persist rejected webhook",
				slog.String("error", createErr.Error()))
		}
		return nil, err
	}

	existing, findErr := s.repo.FindWebhookEvent(ctx, in.Provider, verified.EventID)
	if findErr == nil {
		// Duplicate delivery: acknowledge without reprocessing.
		return existing, nil
	}
	if !apperrors.Is(findErr, apperrors.CodeNotFound) {
		return nil, findErr
	}

	record := &WebhookEventRecord{
		Provider:       in.Provider,
		EventID:        verified.EventID,
		SignatureValid: true,
		Payload:        string(in.Body),
		ReceivedAt:     s.clock.Now(),
		ProcessStatus:  WebhookPending,
	}
	if err := s.repo.CreateWebhookEvent(ctx, record); err != nil {
		return nil, err
	}

	if _, err := s.jobs.Enqueue(ctx, queue.JobPaymentWebhook, map[string]any{"webhook_event_id": record.ID}); err != nil {
		// The row is persisted, so the worker retry sweep can still pick it up.
		s.log.ErrorContext(ctx, "payments: failed to enqueue webhook processing",
			slog.Int64("webhook_event_id", record.ID),
			slog.String("error", err.Error()),
		)
	}
	return record, nil
}

// ProcessWebhookEvent applies a persisted, verified webhook. It is idempotent:
// already-processed rows are skipped and a replayed payment is detected by the
// payment status, so a gateway retry can never activate twice.
func (s *service) ProcessWebhookEvent(ctx context.Context, eventRecordID int64) error {
	stored, err := s.repo.FindWebhookEventByID(ctx, eventRecordID)
	if err != nil {
		return err
	}
	if stored.ProcessStatus == WebhookProcessed || stored.ProcessStatus == WebhookIgnored {
		return nil
	}
	if !stored.SignatureValid {
		stored.ProcessStatus = WebhookIgnored
		return s.repo.UpdateWebhookEvent(ctx, stored)
	}

	gateway, err := s.gateways.Get(stored.Provider)
	if err != nil {
		return err
	}
	// Decoding the stored payload through the adapter keeps provider formats
	// inside the adapter boundary.
	header := http.Header{}
	header.Set("X-ScholarBot-Reprocess", "1")
	verified, err := gateway.VerifyWebhook(header, []byte(stored.Payload))
	if err != nil {
		return s.markWebhookFailed(ctx, stored, err)
	}

	changed, err := s.applyVerifiedEvent(ctx, stored.Provider, verified)
	if err != nil {
		return s.markWebhookFailed(ctx, stored, err)
	}
	if !changed {
		// Nothing to apply (already paid). Record it as processed so the sweep
		// stops revisiting it.
		stored.ProcessStatus = WebhookProcessed
	} else {
		stored.ProcessStatus = WebhookProcessed
	}
	now := s.clock.Now()
	stored.ProcessedAt = &now
	return s.repo.UpdateWebhookEvent(ctx, stored)
}

func (s *service) markWebhookFailed(ctx context.Context, stored *WebhookEventRecord, cause error) error {
	stored.ProcessStatus = WebhookFailed
	message := cause.Error()
	stored.Error = &message
	// Persisting the failure state matters more than the handler error, but both
	// are reported so the worker retries.
	if updateErr := s.repo.UpdateWebhookEvent(ctx, stored); updateErr != nil {
		s.log.ErrorContext(ctx, "payments: failed to record webhook failure",
			slog.Int64("webhook_event_id", stored.ID), slog.String("error", updateErr.Error()))
	}
	return cause
}

// ProcessPendingWebhooks drains webhook rows whose queued processing was lost
// (for example a worker crash between persistence and enqueue). The scheduler
// runs it, and it is safe to re-run.
func (s *service) ProcessPendingWebhooks(ctx context.Context, limit int) (int, error) {
	pending, err := s.repo.ListPendingWebhookEvents(ctx, limit)
	if err != nil {
		return 0, err
	}
	processed := 0
	for _, event := range pending {
		if err := s.ProcessWebhookEvent(ctx, event.ID); err != nil {
			s.log.ErrorContext(ctx, "payments: pending webhook processing failed",
				slog.Int64("webhook_event_id", event.ID), slog.String("error", err.Error()))
			continue
		}
		processed++
	}
	return processed, nil
}

// applyVerifiedEvent marks the payment and order paid, then notifies billing.
// Amount and currency are verified against the order before anything activates.
func (s *service) applyVerifiedEvent(ctx context.Context, provider string, event WebhookEvent) (bool, error) {
	payment, err := s.repo.FindPaymentByProviderRef(ctx, provider, event.ProviderRef)
	if err != nil {
		return false, err
	}
	if payment.Status == PaymentPaid {
		return false, nil // Already applied.
	}
	if event.Failed {
		payment.Status = PaymentFailed
		return true, s.repo.UpdatePayment(ctx, payment)
	}
	if !event.Paid {
		return false, nil
	}

	order, err := s.repo.FindOrderByID(ctx, payment.OrderID)
	if err != nil {
		return false, err
	}
	// Verify the amount against the order: a gateway event that claims a smaller
	// amount must never activate a subscription.
	if event.AmountMinor != 0 && event.AmountMinor != order.AmountMinor {
		return false, apperrors.Validation("webhook amount does not match the order").
			WithDetail("expected_minor", order.AmountMinor).
			WithDetail("received_minor", event.AmountMinor)
	}
	if event.Currency != "" && event.Currency != order.Currency {
		return false, apperrors.Validation("webhook currency does not match the order").
			WithDetail("expected", order.Currency).
			WithDetail("received", event.Currency)
	}

	paidAt := s.clock.Now()
	if event.PaidAt != nil {
		paidAt = *event.PaidAt
	}
	payment.Status = PaymentPaid
	payment.PaidAt = &paidAt
	if err := s.repo.UpdatePayment(ctx, payment); err != nil {
		return false, err
	}

	order.Status = OrderPaid
	if err := s.repo.UpdateOrder(ctx, order); err != nil {
		return false, err
	}

	if s.paid != nil {
		if err := s.paid.HandleOrderPaid(ctx, PaidEvent{
			OrderID:        order.ID,
			OrderPublicID:  order.PublicID,
			UserID:         order.UserID,
			SubscriptionID: order.SubscriptionID,
			PlanPriceID:    order.PlanPriceID,
			AmountMinor:    order.AmountMinor,
			Currency:       order.Currency,
			PaymentID:      payment.ID,
			Provider:       provider,
			ProviderRef:    payment.ProviderRef,
		}); err != nil {
			return false, err
		}
	}
	return true, nil
}

// Reconcile queries the gateway for open orders to catch missed webhooks. It is
// the safety net required by CONVENTIONS.md §7.
func (s *service) Reconcile(ctx context.Context, limit int) (int, error) {
	now := s.clock.Now()
	open, err := s.repo.ListOpenOrders(ctx, now, limit)
	if err != nil {
		return 0, err
	}

	updated := 0
	for _, order := range open {
		payments, payErr := s.repo.FindPaymentsByOrder(ctx, order.ID)
		if payErr != nil {
			s.log.ErrorContext(ctx, "payments: reconcile could not load payments",
				slog.String("order_public_id", order.PublicID), slog.String("error", payErr.Error()))
			continue
		}
		if len(payments) == 0 {
			continue
		}
		payment := payments[len(payments)-1]
		gateway, gatewayErr := s.gateways.Get(payment.Provider)
		if gatewayErr != nil {
			continue
		}
		status, lookupErr := gateway.GetCharge(ctx, payment.ProviderRef)
		if lookupErr != nil {
			s.log.WarnContext(ctx, "payments: gateway lookup failed",
				slog.String("order_public_id", order.PublicID), slog.String("error", lookupErr.Error()))
			continue
		}
		if !status.Paid {
			continue
		}
		event := WebhookEvent{
			EventID:     "reconcile-" + payment.ProviderRef,
			ProviderRef: payment.ProviderRef,
			Paid:        true,
			AmountMinor: status.AmountMinor,
			Currency:    status.Currency,
			PaidAt:      status.PaidAt,
		}
		applied, applyErr := s.applyVerifiedEvent(ctx, payment.Provider, event)
		if applyErr != nil {
			s.log.ErrorContext(ctx, "payments: reconcile apply failed",
				slog.String("order_public_id", order.PublicID), slog.String("error", applyErr.Error()))
			continue
		}
		if applied {
			updated++
			s.log.InfoContext(ctx, "payments: reconciled missed payment",
				slog.String("order_public_id", order.PublicID))
		}
	}
	return updated, nil
}

// ExpireStaleOrders marks open orders past their expiry so the checkout screen
// can stop polling and show the retry path.
func (s *service) ExpireStaleOrders(ctx context.Context, limit int) (int, error) {
	now := s.clock.Now()
	open, err := s.repo.ListOpenOrders(ctx, now.Add(-s.orderTTL), limit)
	if err != nil {
		return 0, err
	}
	expired := 0
	for i := range open {
		order := &open[i]
		if !order.Expired(now) {
			continue
		}
		order.Status = OrderExpired
		if err := s.repo.UpdateOrder(ctx, order); err != nil {
			s.log.ErrorContext(ctx, "payments: failed to expire order",
				slog.String("order_public_id", order.PublicID), slog.String("error", err.Error()))
			continue
		}
		expired++
	}
	return expired, nil
}

// ListOrders is the admin listing.
func (s *service) ListOrders(ctx context.Context, filter OrderFilter) ([]Order, int64, error) {
	return s.repo.ListOrders(ctx, filter)
}

// Stats returns payment counters for the admin overview.
func (s *service) Stats(ctx context.Context) (PaymentStats, error) {
	var stats PaymentStats
	paid, err := s.repo.CountOrdersByStatus(ctx, OrderPaid)
	if err != nil {
		return PaymentStats{}, err
	}
	stats.PaidOrders = paid

	awaiting, err := s.repo.CountOrdersByStatus(ctx, OrderAwaitingPayment)
	if err != nil {
		return PaymentStats{}, err
	}
	stats.AwaitingPayment = awaiting

	expired, err := s.repo.CountOrdersByStatus(ctx, OrderExpired)
	if err != nil {
		return PaymentStats{}, err
	}
	stats.ExpiredOrders = expired

	webhooks, err := s.repo.CountUnprocessedWebhooks(ctx)
	if err != nil {
		return PaymentStats{}, err
	}
	stats.UnprocessedWebhooks = webhooks
	return stats, nil
}

// Providers lists the configured gateways.
func (s *service) Providers() []string { return s.gateways.Names() }

// encodeRaw renders a raw gateway payload for storage, never failing the caller.
func encodeRaw(raw []byte) string {
	if len(raw) == 0 {
		return "{}"
	}
	if json.Valid(raw) {
		return string(raw)
	}
	encoded, err := json.Marshal(string(raw))
	if err != nil {
		return "{}"
	}
	return string(encoded)
}
