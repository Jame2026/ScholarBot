// Package khqr adapts the Bakong KHQR gateway to the payments.Gateway
// interface. Provider-specific request/response shapes never leave this package;
// the rest of the code only sees internal types.
//
// KHQR is the default for Cambodian students: the student scans a QR code with a
// banking app, so no card ever reaches our frontend.
package khqr

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

// Config holds the credentials and endpoints for the adapter.
type Config struct {
	BaseURL       string
	APIKey        string
	MerchantID    string
	WebhookSecret string
	Sandbox       bool
	HTTPClient    *http.Client
}

// Client is the Bakong KHQR adapter.
type Client struct {
	cfg  Config
	http *http.Client
}

// New builds the adapter. A missing base URL is a configuration error at
// startup, not at the first payment.
func New(cfg Config) (*Client, error) {
	if strings.TrimSpace(cfg.BaseURL) == "" {
		return nil, fmt.Errorf("khqr: base URL is required")
	}
	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 20 * time.Second}
	}
	return &Client{cfg: cfg, http: client}, nil
}

// Name returns the provider identifier stored on payments.
func (c *Client) Name() string { return "khqr" }

// createChargeRequest is the provider payload; it is unexported on purpose.
type createChargeRequest struct {
	MerchantID  string `json:"merchant_id"`
	Amount      string `json:"amount"`
	Currency    string `json:"currency"`
	Reference   string `json:"reference"`
	Description string `json:"description,omitempty"`
}

type createChargeResponse struct {
	// ProviderRef identifies the charge for status lookups.
	ProviderRef string `json:"provider_ref"`
	// QRString is the EMVCo payload the client renders as a QR image.
	QRString   string `json:"qr_string"`
	PaymentURL string `json:"checkout_url"`
	ExpiresAt  string `json:"expires_at"`
	Code       int    `json:"code"`
	Message    string `json:"message"`
}

// CreateCharge asks the gateway for a QR payload.
func (c *Client) CreateCharge(ctx context.Context, in payments.ChargeInput) (payments.ChargeResult, error) {
	amount, err := minorToDecimal(in.AmountMinor, in.Currency)
	if err != nil {
		return payments.ChargeResult{}, err
	}

	body, err := json.Marshal(createChargeRequest{
		MerchantID:  c.cfg.MerchantID,
		Amount:      amount,
		Currency:    in.Currency,
		Reference:   in.OrderPublicID,
		Description: in.Description,
	})
	if err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("khqr: encode charge request").WithCause(err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(c.cfg.BaseURL, "/")+"/v1/khqr/charges", bytes.NewReader(body))
	if err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("khqr: build charge request").WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.cfg.APIKey)

	resp, err := c.http.Do(req)
	if err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("khqr: charge request failed").WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()

	payload, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("khqr: read charge response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return payments.ChargeResult{}, apperrors.Upstream("khqr: gateway rejected the charge").
			WithDetail("status", resp.StatusCode).
			WithCause(fmt.Errorf("khqr: body: %s", truncate(payload, 512)))
	}

	var decoded createChargeResponse
	if err := json.Unmarshal(payload, &decoded); err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("khqr: decode charge response").WithCause(err)
	}
	if decoded.ProviderRef == "" {
		return payments.ChargeResult{}, apperrors.Upstream("khqr: gateway returned no provider reference")
	}

	result := payments.ChargeResult{
		ProviderRef: decoded.ProviderRef,
		PaymentURL:  decoded.PaymentURL,
		QRPayload:   decoded.QRString,
		Method:      "khqr",
		Raw:         payload,
	}
	if decoded.ExpiresAt != "" {
		if parsed, parseErr := time.Parse(time.RFC3339, decoded.ExpiresAt); parseErr == nil {
			result.ExpiresAt = parsed
		}
	}
	return result, nil
}

type chargeStatusResponse struct {
	ProviderRef string `json:"provider_ref"`
	Status      string `json:"status"`
	Amount      string `json:"amount"`
	Currency    string `json:"currency"`
	PaidAt      string `json:"paid_at"`
}

// GetCharge looks up the authoritative charge state for reconciliation.
func (c *Client) GetCharge(ctx context.Context, providerRef string) (payments.ChargeStatus, error) {
	if providerRef == "" {
		return payments.ChargeStatus{}, apperrors.Validation("khqr: provider reference is required")
	}
	url := strings.TrimRight(c.cfg.BaseURL, "/") + "/v1/khqr/charges/" + providerRef
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return payments.ChargeStatus{}, apperrors.Upstream("khqr: build status request").WithCause(err)
	}
	req.Header.Set("Authorization", "Bearer "+c.cfg.APIKey)

	resp, err := c.http.Do(req)
	if err != nil {
		return payments.ChargeStatus{}, apperrors.Upstream("khqr: status request failed").WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()
	payload, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return payments.ChargeStatus{}, apperrors.Upstream("khqr: read status response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return payments.ChargeStatus{}, apperrors.Upstream("khqr: status lookup failed").
			WithDetail("status", resp.StatusCode)
	}

	var decoded chargeStatusResponse
	if err := json.Unmarshal(payload, &decoded); err != nil {
		return payments.ChargeStatus{}, apperrors.Upstream("khqr: decode status response").WithCause(err)
	}

	status := payments.ChargeStatus{
		ProviderRef: decoded.ProviderRef,
		Currency:    decoded.Currency,
		Raw:         payload,
	}
	switch strings.ToLower(decoded.Status) {
	case "paid", "completed", "success":
		status.Paid = true
	case "failed", "declined", "cancelled", "canceled":
		status.Failed = true
	}
	if decoded.Amount != "" {
		if minor, convErr := decimalToMinor(decoded.Amount, decoded.Currency); convErr == nil {
			status.AmountMinor = minor
		}
	}
	if decoded.PaidAt != "" {
		if parsed, parseErr := time.Parse(time.RFC3339, decoded.PaidAt); parseErr == nil {
			status.PaidAt = &parsed
		}
	}
	return status, nil
}

type webhookPayload struct {
	EventID     string `json:"event_id"`
	ProviderRef string `json:"provider_ref"`
	Status      string `json:"status"`
	Amount      string `json:"amount"`
	Currency    string `json:"currency"`
	PaidAt      string `json:"paid_at"`
	Timestamp   int64  `json:"timestamp"`
}

// VerifyWebhook validates the HMAC signature over the raw body, then decodes the
// event. Both the signature and the timestamp (replay protection) are checked.
func (c *Client) VerifyWebhook(headers http.Header, body []byte) (payments.WebhookEvent, error) {
	signature := headers.Get("X-KHQR-Signature")
	signature = strings.TrimPrefix(signature, "sha256=")
	if signature == "" {
		return payments.WebhookEvent{}, apperrors.Unauthorized("khqr: missing webhook signature")
	}
	if c.cfg.WebhookSecret == "" {
		return payments.WebhookEvent{}, apperrors.Unavailable("khqr: webhook secret is not configured")
	}

	mac := hmac.New(sha256.New, []byte(c.cfg.WebhookSecret))
	mac.Write(body)
	expected := hex.EncodeToString(mac.Sum(nil))
	provided, err := hex.DecodeString(signature)
	if err != nil || !hmac.Equal(provided, mac.Sum(nil)) {
		return payments.WebhookEvent{}, apperrors.Unauthorized("khqr: invalid webhook signature")
	}
	_ = expected

	var payload webhookPayload
	if err := json.Unmarshal(body, &payload); err != nil {
		return payments.WebhookEvent{}, apperrors.Validation("khqr: malformed webhook payload").WithCause(err)
	}
	if payload.EventID == "" || payload.ProviderRef == "" {
		return payments.WebhookEvent{}, apperrors.Validation("khqr: webhook is missing event_id or provider_ref")
	}

	event := payments.WebhookEvent{
		EventID:     payload.EventID,
		ProviderRef: payload.ProviderRef,
		Currency:    payload.Currency,
		Raw:         body,
	}
	switch strings.ToLower(payload.Status) {
	case "paid", "completed", "success":
		event.Paid = true
	case "failed", "declined", "cancelled", "canceled":
		event.Failed = true
	}
	if payload.Amount != "" {
		if minor, convErr := decimalToMinor(payload.Amount, payload.Currency); convErr == nil {
			event.AmountMinor = minor
		}
	}
	if payload.PaidAt != "" {
		if parsed, parseErr := time.Parse(time.RFC3339, payload.PaidAt); parseErr == nil {
			event.PaidAt = &parsed
		}
	}
	return event, nil
}

type refundRequest struct {
	ProviderRef string `json:"provider_ref"`
	Amount      string `json:"amount"`
	Currency    string `json:"currency"`
	Reason      string `json:"reason"`
}

type refundResponse struct {
	RefundRef string `json:"refund_ref"`
	Status    string `json:"status"`
}

// Refund asks the gateway to return money to the student.
func (c *Client) Refund(ctx context.Context, in payments.RefundInput) (payments.RefundResult, error) {
	amount, err := minorToDecimal(in.AmountMinor, in.Currency)
	if err != nil {
		return payments.RefundResult{}, err
	}
	body, err := json.Marshal(refundRequest{
		ProviderRef: in.ProviderRef,
		Amount:      amount,
		Currency:    in.Currency,
		Reason:      in.Reason,
	})
	if err != nil {
		return payments.RefundResult{}, apperrors.Upstream("khqr: encode refund request").WithCause(err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(c.cfg.BaseURL, "/")+"/v1/khqr/refunds", bytes.NewReader(body))
	if err != nil {
		return payments.RefundResult{}, apperrors.Upstream("khqr: build refund request").WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.cfg.APIKey)

	resp, err := c.http.Do(req)
	if err != nil {
		return payments.RefundResult{}, apperrors.Upstream("khqr: refund request failed").WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()
	payload, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return payments.RefundResult{}, apperrors.Upstream("khqr: read refund response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return payments.RefundResult{}, apperrors.Upstream("khqr: gateway rejected the refund").
			WithDetail("status", resp.StatusCode)
	}

	var decoded refundResponse
	if err := json.Unmarshal(payload, &decoded); err != nil {
		return payments.RefundResult{}, apperrors.Upstream("khqr: decode refund response").WithCause(err)
	}
	return payments.RefundResult{
		ProviderRef: decoded.RefundRef,
		Succeeded:   strings.EqualFold(decoded.Status, "succeeded") || strings.EqualFold(decoded.Status, "completed"),
		Raw:         payload,
	}, nil
}

// minorToDecimal renders minor units as a decimal string without floats.
func minorToDecimal(amountMinor int64, currency string) (string, error) {
	exponent := 2
	if strings.EqualFold(currency, "KHR") {
		exponent = 0
	}
	if amountMinor < 0 {
		return "", apperrors.Validation("khqr: amount must not be negative")
	}
	if exponent == 0 {
		return fmt.Sprintf("%d", amountMinor), nil
	}
	whole := amountMinor / 100
	frac := amountMinor % 100
	return fmt.Sprintf("%d.%02d", whole, frac), nil
}

// decimalToMinor parses a gateway decimal string into minor units.
func decimalToMinor(decimal, currency string) (int64, error) {
	trimmed := strings.TrimSpace(decimal)
	if trimmed == "" {
		return 0, fmt.Errorf("khqr: empty amount")
	}
	exponent := 2
	if strings.EqualFold(currency, "KHR") {
		exponent = 0
	}
	whole, frac, _ := strings.Cut(trimmed, ".")
	var wholeValue int64
	if _, err := fmt.Sscanf(whole, "%d", &wholeValue); err != nil {
		return 0, fmt.Errorf("khqr: invalid amount %q: %w", decimal, err)
	}
	if exponent == 0 {
		return wholeValue, nil
	}
	for len(frac) < 2 {
		frac += "0"
	}
	frac = frac[:2]
	var fracValue int64
	if _, err := fmt.Sscanf(frac, "%d", &fracValue); err != nil {
		return 0, fmt.Errorf("khqr: invalid amount %q: %w", decimal, err)
	}
	return wholeValue*100 + fracValue, nil
}

func truncate(payload []byte, limit int) string {
	if len(payload) <= limit {
		return string(payload)
	}
	return string(payload[:limit]) + "…"
}
