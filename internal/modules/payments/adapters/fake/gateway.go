// Package fake is an in-memory payments.Gateway used by unit tests and by local
// development. It never calls a real provider: CONVENTIONS.md §7 forbids real
// gateway traffic from tests.
package fake

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

// Gateway is a programmable fake gateway.
type Gateway struct {
	mu sync.Mutex

	provider   string
	webhookKey string
	nextRef    int

	// charges holds the state of every created charge, keyed by provider ref.
	charges map[string]*chargeState
	// CreateErr, when set, makes CreateCharge fail.
	CreateErr error
	// RefundErr, when set, makes Refund fail.
	RefundErr error
	// Refunds records every refund request for assertions.
	Refunds []payments.RefundInput
}

type chargeState struct {
	amountMinor int64
	currency    string
	paid        bool
	failed      bool
	paidAt      *time.Time
}

// New builds a fake gateway for the given provider name.
func New(provider string) *Gateway {
	if provider == "" {
		provider = "fake"
	}
	return &Gateway{
		provider:   provider,
		webhookKey: "fake-webhook-secret",
		charges:    map[string]*chargeState{},
	}
}

// Name returns the provider identifier.
func (g *Gateway) Name() string { return g.provider }

// CreateCharge records a charge and returns a deterministic QR payload.
func (g *Gateway) CreateCharge(_ context.Context, in payments.ChargeInput) (payments.ChargeResult, error) {
	if g.CreateErr != nil {
		return payments.ChargeResult{}, g.CreateErr
	}
	g.mu.Lock()
	defer g.mu.Unlock()

	g.nextRef++
	ref := fmt.Sprintf("fake_ref_%d", g.nextRef)
	g.charges[ref] = &chargeState{
		amountMinor: in.AmountMinor,
		currency:    in.Currency,
	}
	return payments.ChargeResult{
		ProviderRef: ref,
		PaymentURL:  "https://sandbox.invalid/pay/" + ref,
		QRPayload:   "00020101021234" + ref,
		Method:      "qr",
		ExpiresAt:   time.Now().UTC().Add(30 * time.Minute),
		Raw:         []byte(`{"provider_ref":"` + ref + `"}`),
	}, nil
}

// GetCharge returns the recorded state of a charge.
func (g *Gateway) GetCharge(_ context.Context, providerRef string) (payments.ChargeStatus, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	state, ok := g.charges[providerRef]
	if !ok {
		return payments.ChargeStatus{}, apperrors.NotFound("fake: charge not found")
	}
	return payments.ChargeStatus{
		ProviderRef: providerRef,
		Paid:        state.paid,
		Failed:      state.failed,
		AmountMinor: state.amountMinor,
		Currency:    state.currency,
		PaidAt:      state.paidAt,
	}, nil
}

// MarkPaid simulates the gateway confirming a payment, which is what the
// reconciliation sweep observes.
func (g *Gateway) MarkPaid(providerRef string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if state, ok := g.charges[providerRef]; ok {
		now := time.Now().UTC()
		state.paid = true
		state.paidAt = &now
	}
}

// MarkFailed simulates a declined payment.
func (g *Gateway) MarkFailed(providerRef string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if state, ok := g.charges[providerRef]; ok {
		state.failed = true
	}
}

// SignedWebhook builds a signed webhook body an adapter will accept.
func (g *Gateway) SignedWebhook(eventID, providerRef, status string, amountMinor int64, currency string) (http.Header, []byte) {
	payload := map[string]any{
		"event_id":     eventID,
		"provider_ref": providerRef,
		"status":       status,
		"amount":       formatAmount(amountMinor, currency),
		"currency":     currency,
		"paid_at":      time.Now().UTC().Format(time.RFC3339),
	}
	body, _ := json.Marshal(payload)

	mac := hmac.New(sha256.New, []byte(g.webhookKey))
	mac.Write(body)
	header := http.Header{}
	header.Set("X-Fake-Signature", "sha256="+hex.EncodeToString(mac.Sum(nil)))
	return header, body
}

// VerifyWebhook validates the fake signature and decodes the event.
func (g *Gateway) VerifyWebhook(headers http.Header, body []byte) (payments.WebhookEvent, error) {
	signature := strings.TrimPrefix(headers.Get("X-Fake-Signature"), "sha256=")
	mac := hmac.New(sha256.New, []byte(g.webhookKey))
	mac.Write(body)
	provided, err := hex.DecodeString(signature)
	if err != nil || !hmac.Equal(provided, mac.Sum(nil)) {
		return payments.WebhookEvent{}, apperrors.Unauthorized("fake: invalid webhook signature")
	}

	var payload struct {
		EventID     string `json:"event_id"`
		ProviderRef string `json:"provider_ref"`
		Status      string `json:"status"`
		Amount      string `json:"amount"`
		Currency    string `json:"currency"`
		PaidAt      string `json:"paid_at"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return payments.WebhookEvent{}, apperrors.Validation("fake: malformed webhook")
	}

	event := payments.WebhookEvent{
		EventID:     payload.EventID,
		ProviderRef: payload.ProviderRef,
		Currency:    payload.Currency,
		Raw:         body,
	}
	switch payload.Status {
	case "paid":
		event.Paid = true
	case "failed":
		event.Failed = true
	}
	event.AmountMinor = parseAmount(payload.Amount, payload.Currency)
	if payload.PaidAt != "" {
		if parsed, parseErr := time.Parse(time.RFC3339, payload.PaidAt); parseErr == nil {
			event.PaidAt = &parsed
		}
	}
	return event, nil
}

// Refund records a refund and returns success unless RefundErr is set.
func (g *Gateway) Refund(_ context.Context, in payments.RefundInput) (payments.RefundResult, error) {
	if g.RefundErr != nil {
		return payments.RefundResult{}, g.RefundErr
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	g.Refunds = append(g.Refunds, in)
	return payments.RefundResult{
		ProviderRef: "fake_refund_" + in.ProviderRef,
		Succeeded:   true,
		Raw:         []byte(`{"status":"succeeded"}`),
	}, nil
}

// Reset clears all recorded state between test cases.
func (g *Gateway) Reset() {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.charges = map[string]*chargeState{}
	g.Refunds = nil
	g.nextRef = 0
	g.CreateErr = nil
	g.RefundErr = nil
}

func formatAmount(amountMinor int64, currency string) string {
	if strings.EqualFold(currency, "KHR") {
		return fmt.Sprintf("%d", amountMinor)
	}
	return fmt.Sprintf("%d.%02d", amountMinor/100, amountMinor%100)
}

func parseAmount(value, currency string) int64 {
	whole, frac, _ := strings.Cut(value, ".")
	var wholeValue int64
	fmt.Sscanf(whole, "%d", &wholeValue)
	if strings.EqualFold(currency, "KHR") {
		return wholeValue
	}
	for len(frac) < 2 {
		frac += "0"
	}
	var fracValue int64
	fmt.Sscanf(frac[:2], "%d", &fracValue)
	return wholeValue*100 + fracValue
}
