package payments

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// fakeWebhookSecret is the key the fake gateway adapter signs with.
const fakeWebhookSecret = "fake-webhook-secret"

// fakeRepository is an in-memory Repository for the payments unit tests. It
// mirrors the constraints that matter: unique (provider, provider_ref),
// unique (provider, event_id), and no duplicate order for an idempotency key.
type fakeRepository struct {
	mu       sync.Mutex
	orders   map[string]*Order
	payments map[int64]*Payment
	webhooks map[int64]*WebhookEventRecord
	refunds  map[int64]*Refund
	nextID   int64
}

func newFakeRepository() *fakeRepository {
	return &fakeRepository{
		orders:   map[string]*Order{},
		payments: map[int64]*Payment{},
		webhooks: map[int64]*WebhookEventRecord{},
		refunds:  map[int64]*Refund{},
		nextID:   1,
	}
}

func (f *fakeRepository) WithTx(_ *gorm.DB) Repository { return f }

func (f *fakeRepository) findOrderByIDLocked(id int64) (*Order, bool) {
	for _, order := range f.orders {
		if order.ID == id {
			return order, true
		}
	}
	return nil, false
}

func (f *fakeRepository) FindOrderByPublicID(_ context.Context, publicID string) (*Order, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	order, ok := f.orders[publicID]
	if !ok {
		return nil, apperrors.NotFound("order not found")
	}
	cloned := *order
	return &cloned, nil
}

func (f *fakeRepository) FindOrderByID(_ context.Context, id int64) (*Order, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	order, ok := f.findOrderByIDLocked(id)
	if !ok {
		return nil, apperrors.NotFound("order not found")
	}
	cloned := *order
	return &cloned, nil
}

func (f *fakeRepository) FindOpenOrderByUser(_ context.Context, userID int64) (*Order, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var best *Order
	for _, order := range f.orders {
		if order.UserID == userID && order.IsOpen() {
			if best == nil || order.ID > best.ID {
				best = order
			}
		}
	}
	if best == nil {
		return nil, apperrors.NotFound("order not found")
	}
	cloned := *best
	return &cloned, nil
}

func (f *fakeRepository) FindOrderByIdempotencyKey(_ context.Context, userID int64, key string) (*Order, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, order := range f.orders {
		if order.UserID == userID && order.IdempotencyKey != nil && *order.IdempotencyKey == key {
			cloned := *order
			return &cloned, nil
		}
	}
	return nil, apperrors.NotFound("order not found")
}

func (f *fakeRepository) CreateOrder(_ context.Context, order *Order) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if order.ID == 0 {
		order.ID = f.nextID
		f.nextID++
	}
	cloned := *order
	f.orders[order.PublicID] = &cloned
	return nil
}

func (f *fakeRepository) UpdateOrder(_ context.Context, order *Order) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	stored, ok := f.orders[order.PublicID]
	if !ok {
		return apperrors.NotFound("order not found")
	}
	stored.Status = order.Status
	stored.SubscriptionID = order.SubscriptionID
	return nil
}

func (f *fakeRepository) ListOrders(_ context.Context, filter OrderFilter) ([]Order, int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Order
	for _, order := range f.orders {
		if filter.Status != "" && order.Status != filter.Status {
			continue
		}
		out = append(out, *order)
	}
	return out, int64(len(out)), nil
}

func (f *fakeRepository) ListOpenOrders(_ context.Context, before time.Time, _ int) ([]Order, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Order
	for _, order := range f.orders {
		if order.IsOpen() && !order.CreatedAt.After(before) {
			out = append(out, *order)
		}
	}
	return out, nil
}

func (f *fakeRepository) CountOrdersByStatus(_ context.Context, status string) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var total int64
	for _, order := range f.orders {
		if order.Status == status {
			total++
		}
	}
	return total, nil
}

func (f *fakeRepository) FindPaymentByProviderRef(_ context.Context, provider, ref string) (*Payment, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, payment := range f.payments {
		if payment.Provider == provider && payment.ProviderRef == ref {
			cloned := *payment
			return &cloned, nil
		}
	}
	return nil, apperrors.NotFound("payment not found")
}

func (f *fakeRepository) FindPaymentsByOrder(_ context.Context, orderID int64) ([]Payment, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Payment
	for _, payment := range f.payments {
		if payment.OrderID == orderID {
			out = append(out, *payment)
		}
	}
	for i := 0; i < len(out); i++ {
		for j := i + 1; j < len(out); j++ {
			if out[j].ID < out[i].ID {
				out[i], out[j] = out[j], out[i]
			}
		}
	}
	return out, nil
}

func (f *fakeRepository) CreatePayment(_ context.Context, payment *Payment) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, existing := range f.payments {
		if existing.Provider == payment.Provider && existing.ProviderRef == payment.ProviderRef {
			return apperrors.Conflict("duplicate provider reference")
		}
	}
	if payment.ID == 0 {
		payment.ID = f.nextID
		f.nextID++
	}
	cloned := *payment
	f.payments[payment.ID] = &cloned
	return nil
}

func (f *fakeRepository) UpdatePayment(_ context.Context, payment *Payment) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	stored, ok := f.payments[payment.ID]
	if !ok {
		return apperrors.NotFound("payment not found")
	}
	stored.Status = payment.Status
	stored.PaidAt = payment.PaidAt
	return nil
}

func (f *fakeRepository) CreateWebhookEvent(_ context.Context, event *WebhookEventRecord) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, existing := range f.webhooks {
		if existing.Provider == event.Provider && existing.EventID == event.EventID {
			return apperrors.Conflict("duplicate webhook event")
		}
	}
	if event.ID == 0 {
		event.ID = f.nextID
		f.nextID++
	}
	cloned := *event
	f.webhooks[event.ID] = &cloned
	return nil
}

func (f *fakeRepository) FindWebhookEvent(_ context.Context, provider, eventID string) (*WebhookEventRecord, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, event := range f.webhooks {
		if event.Provider == provider && event.EventID == eventID {
			cloned := *event
			return &cloned, nil
		}
	}
	return nil, apperrors.NotFound("webhook event not found")
}

func (f *fakeRepository) FindWebhookEventByID(_ context.Context, id int64) (*WebhookEventRecord, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	event, ok := f.webhooks[id]
	if !ok {
		return nil, apperrors.NotFound("webhook event not found")
	}
	cloned := *event
	return &cloned, nil
}

func (f *fakeRepository) UpdateWebhookEvent(_ context.Context, event *WebhookEventRecord) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	stored, ok := f.webhooks[event.ID]
	if !ok {
		return apperrors.NotFound("webhook event not found")
	}
	stored.ProcessStatus = event.ProcessStatus
	stored.ProcessedAt = event.ProcessedAt
	stored.Error = event.Error
	return nil
}

func (f *fakeRepository) CountUnprocessedWebhooks(_ context.Context) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var total int64
	for _, event := range f.webhooks {
		if event.ProcessStatus == WebhookPending {
			total++
		}
	}
	return total, nil
}

func (f *fakeRepository) ListPendingWebhookEvents(_ context.Context, _ int) ([]WebhookEventRecord, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []WebhookEventRecord
	for _, event := range f.webhooks {
		if event.ProcessStatus == WebhookPending {
			out = append(out, *event)
		}
	}
	return out, nil
}

func (f *fakeRepository) CreateRefund(_ context.Context, refund *Refund) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if refund.ID == 0 {
		refund.ID = f.nextID
		f.nextID++
	}
	cloned := *refund
	f.refunds[refund.ID] = &cloned
	return nil
}

func (f *fakeRepository) UpdateRefund(_ context.Context, refund *Refund) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	stored, ok := f.refunds[refund.ID]
	if !ok {
		return apperrors.NotFound("refund not found")
	}
	stored.Status = refund.Status
	stored.ProviderRef = refund.ProviderRef
	return nil
}

func (f *fakeRepository) ListRefundsByPayment(_ context.Context, paymentID int64) ([]Refund, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Refund
	for _, refund := range f.refunds {
		if refund.PaymentID == paymentID {
			out = append(out, *refund)
		}
	}
	return out, nil
}

// fakeTransactor runs work inline against the fake repository.
type fakeTransactor struct {
	repo Repository
}

func (t fakeTransactor) Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error {
	return fn(ctx, t.repo)
}

// fakeJobs records enqueued jobs without executing them.
type fakeJobs struct {
	mu   sync.Mutex
	jobs []JobCall
}

// JobCall records one enqueue.
type JobCall struct {
	Name    string
	Payload any
}

func (q *fakeJobs) Enqueue(_ context.Context, name string, payload any, _ ...queue.Option) (string, error) {
	q.mu.Lock()
	defer q.mu.Unlock()
	q.jobs = append(q.jobs, JobCall{Name: name, Payload: payload})
	return fmt.Sprintf("job-%d", len(q.jobs)), nil
}

// Register satisfies the queue contract; unit tests never start a worker.
func (q *fakeJobs) Register(string, queue.Handler) error { return nil }

// Start satisfies the queue contract.
func (q *fakeJobs) Start(context.Context) error { return nil }

// Shutdown satisfies the queue contract.
func (q *fakeJobs) Shutdown(context.Context) error { return nil }

// fakeQuotes resolves plan prices without touching billing.
type fakeQuotes struct {
	amountMinor int64
	currency    string
	planID      int64
	active      bool
	err         error
}

func (q fakeQuotes) QuotePrice(context.Context, int64) (int64, string, int64, bool, error) {
	if q.err != nil {
		return 0, "", 0, false, q.err
	}
	return q.amountMinor, q.currency, q.planID, q.active, nil
}

// recordingPaidHandler captures HandleOrderPaid calls.
type recordingPaidHandler struct {
	mu     sync.Mutex
	events []PaidEvent
	err    error
}

func (h *recordingPaidHandler) HandleOrderPaid(_ context.Context, event PaidEvent) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.err != nil {
		return h.err
	}
	h.events = append(h.events, event)
	return nil
}

func (h *recordingPaidHandler) count() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.events)
}

// signedWebhook builds a valid fake-gateway webhook for the given charge.
func signedWebhook(eventID, providerRef, status string, amountMinor int64, currency string) (http.Header, []byte) {
	payload := map[string]any{
		"event_id":     eventID,
		"provider_ref": providerRef,
		"status":       status,
		"amount":       amountDecimal(amountMinor, currency),
		"currency":     currency,
		"paid_at":      time.Now().UTC().Format(time.RFC3339),
	}
	body, _ := json.Marshal(payload)

	mac := hmac.New(sha256.New, []byte(fakeWebhookSecret))
	mac.Write(body)
	header := http.Header{}
	header.Set("X-Fake-Signature", "sha256="+hex.EncodeToString(mac.Sum(nil)))
	return header, body
}

func amountDecimal(amountMinor int64, currency string) string {
	if currency == "KHR" {
		return fmt.Sprintf("%d", amountMinor)
	}
	return fmt.Sprintf("%d.%02d", amountMinor/100, amountMinor%100)
}
