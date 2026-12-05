// Package payway adapts the PayWay hosted-checkout gateway to the
// payments.Gateway interface. Cards are entered on the gateway's own page, so no
// card data ever touches ScholarBot.
package payway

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
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

// Config holds the adapter credentials.
type Config struct {
	BaseURL       string
	APIKey        string
	MerchantID    string
	WebhookSecret string
	Sandbox       bool
	HTTPClient    *http.Client
}

// Client is the PayWay adapter.
type Client struct {
	cfg  Config
	http *http.Client
}

// New builds the adapter.
func New(cfg Config) (*Client, error) {
	if strings.TrimSpace(cfg.BaseURL) == "" {
		return nil, fmt.Errorf("payway: base URL is required")
	}
	client := cfg.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 20 * time.Second}
	}
	return &Client{cfg: cfg, http: client}, nil
}

// Name returns the provider identifier.
func (c *Client) Name() string { return "payway" }

type checkoutRequest struct {
	MerchantID  string `json:"merchant_id"`
	Amount      string `json:"amount"`
	Currency    string `json:"currency"`
	Reference   string `json:"reference"`
	ReturnURL   string `json:"return_url,omitempty"`
	Description string `json:"description,omitempty"`
}

type checkoutResponse struct {
	ProviderRef string `json:"transaction_id"`
	CheckoutURL string `json:"checkout_url"`
	ExpiresAt   string `json:"expires_at"`
}

// CreateCharge creates a hosted checkout session and returns its URL.
func (c *Client) CreateCharge(ctx context.Context, in payments.ChargeInput) (payments.ChargeResult, error) {
	amount, err := minorToDecimal(in.AmountMinor, in.Currency)
	if err != nil {
		return payments.ChargeResult{}, err
	}
	body, err := json.Marshal(checkoutRequest{
		MerchantID:  c.cfg.MerchantID,
		Amount:      amount,
		Currency:    in.Currency,
		Reference:   in.OrderPublicID,
		ReturnURL:   in.ReturnURL,
		Description: in.Description,
	})
	if err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("payway: encode checkout request").WithCause(err)
	}

	endpoint := strings.TrimRight(c.cfg.BaseURL, "/") + "/api/payment-gateway/v1/payments"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("payway: build checkout request").WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.cfg.APIKey)

	resp, err := c.http.Do(req)
	if err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("payway: checkout request failed").WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()
	payload, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("payway: read checkout response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return payments.ChargeResult{}, apperrors.Upstream("payway: gateway rejected the checkout").
			WithDetail("status", resp.StatusCode)
	}

	var decoded checkoutResponse
	if err := json.Unmarshal(payload, &decoded); err != nil {
		return payments.ChargeResult{}, apperrors.Upstream("payway: decode checkout response").WithCause(err)
	}
	if decoded.ProviderRef == "" || decoded.CheckoutURL == "" {
		return payments.ChargeResult{}, apperrors.Upstream("payway: incomplete checkout response")
	}

	result := payments.ChargeResult{
		ProviderRef: decoded.ProviderRef,
		PaymentURL:  decoded.CheckoutURL,
		Method:      "card",
		Raw:         payload,
	}
	if decoded.ExpiresAt != "" {
		if parsed, parseErr := time.Parse(time.RFC3339, decoded.ExpiresAt); parseErr == nil {
			result.ExpiresAt = parsed
		}
	}
	return result, nil
}

type statusResponse struct {
	TransactionID string `json:"transaction_id"`
	Status        string `json:"status"`
	Amount        string `json:"amount"`
	Currency      string `json:"currency"`
	PaidAt        string `json:"paid_at"`
}

// GetCharge looks up a transaction's authoritative status.
func (c *Client) GetCharge(ctx context.Context, providerRef string) (payments.ChargeStatus, error) {
	if providerRef == "" {
		return payments.ChargeStatus{}, apperrors.Validation("payway: transaction id is required")
	}
	endpoint := strings.TrimRight(c.cfg.BaseURL, "/") + "/api/payment-gateway/v1/payments/" + url.PathEscape(providerRef)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return payments.ChargeStatus{}, apperrors.Upstream("payway: build status request").WithCause(err)
	}
	req.Header.Set("Authorization", "Bearer "+c.cfg.APIKey)

	resp, err := c.http.Do(req)
	if err != nil {
		return payments.ChargeStatus{}, apperrors.Upstream("payway: status request failed").WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()
	payload, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return payments.ChargeStatus{}, apperrors.Upstream("payway: read status response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return payments.ChargeStatus{}, apperrors.Upstream("payway: status lookup failed").
			WithDetail("status", resp.StatusCode)
	}

	var decoded statusResponse
	if err := json.Unmarshal(payload, &decoded); err != nil {
		return payments.ChargeStatus{}, apperrors.Upstream("payway: decode status response").WithCause(err)
	}

	status := payments.ChargeStatus{
		ProviderRef: decoded.TransactionID,
		Currency:    decoded.Currency,
		Raw:         payload,
	}
	switch strings.ToLower(decoded.Status) {
	case "approved", "paid", "completed":
		status.Paid = true
	case "declined", "failed", "cancelled", "canceled", "expired":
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

// VerifyWebhook validates PayWay's HMAC over the raw body.
func (c *Client) VerifyWebhook(headers http.Header, body []byte) (payments.WebhookEvent, error) {
	signature := strings.TrimPrefix(headers.Get("X-PayWay-Signature"), "sha256=")
	if signature == "" {
		return payments.WebhookEvent{}, apperrors.Unauthorized("payway: missing webhook signature")
	}
	if c.cfg.WebhookSecret == "" {
		return payments.WebhookEvent{}, apperrors.Unavailable("payway: webhook secret is not configured")
	}
	mac := hmac.New(sha256.New, []byte(c.cfg.WebhookSecret))
	mac.Write(body)
	provided, err := hex.DecodeString(signature)
	if err != nil || !hmac.Equal(provided, mac.Sum(nil)) {
		return payments.WebhookEvent{}, apperrors.Unauthorized("payway: invalid webhook signature")
	}

	var payload struct {
		EventID       string `json:"event_id"`
		TransactionID string `json:"transaction_id"`
		Status        string `json:"status"`
		Amount        string `json:"amount"`
		Currency      string `json:"currency"`
		PaidAt        string `json:"paid_at"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return payments.WebhookEvent{}, apperrors.Validation("payway: malformed webhook payload").WithCause(err)
	}
	if payload.EventID == "" || payload.TransactionID == "" {
		return payments.WebhookEvent{}, apperrors.Validation("payway: webhook is missing event_id or transaction_id")
	}

	event := payments.WebhookEvent{
		EventID:     payload.EventID,
		ProviderRef: payload.TransactionID,
		Currency:    payload.Currency,
		Raw:         body,
	}
	switch strings.ToLower(payload.Status) {
	case "approved", "paid", "completed":
		event.Paid = true
	case "declined", "failed", "cancelled", "canceled", "expired":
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

// Refund requests a refund of the captured transaction.
func (c *Client) Refund(ctx context.Context, in payments.RefundInput) (payments.RefundResult, error) {
	amount, err := minorToDecimal(in.AmountMinor, in.Currency)
	if err != nil {
		return payments.RefundResult{}, err
	}
	body, err := json.Marshal(map[string]string{
		"transaction_id": in.ProviderRef,
		"amount":         amount,
		"currency":       in.Currency,
		"reason":         in.Reason,
	})
	if err != nil {
		return payments.RefundResult{}, apperrors.Upstream("payway: encode refund request").WithCause(err)
	}

	endpoint := strings.TrimRight(c.cfg.BaseURL, "/") + "/api/payment-gateway/v1/payments/refund"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return payments.RefundResult{}, apperrors.Upstream("payway: build refund request").WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.cfg.APIKey)

	resp, err := c.http.Do(req)
	if err != nil {
		return payments.RefundResult{}, apperrors.Upstream("payway: refund request failed").WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()
	payload, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return payments.RefundResult{}, apperrors.Upstream("payway: read refund response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return payments.RefundResult{}, apperrors.Upstream("payway: gateway rejected the refund").
			WithDetail("status", resp.StatusCode)
	}

	var decoded struct {
		RefundID string `json:"refund_id"`
		Status   string `json:"status"`
	}
	if err := json.Unmarshal(payload, &decoded); err != nil {
		return payments.RefundResult{}, apperrors.Upstream("payway: decode refund response").WithCause(err)
	}
	return payments.RefundResult{
		ProviderRef: decoded.RefundID,
		Succeeded:   strings.EqualFold(decoded.Status, "succeeded") || strings.EqualFold(decoded.Status, "approved"),
		Raw:         payload,
	}, nil
}

func minorToDecimal(amountMinor int64, currency string) (string, error) {
	if amountMinor < 0 {
		return "", apperrors.Validation("payway: amount must not be negative")
	}
	if strings.EqualFold(currency, "KHR") {
		return strconv.FormatInt(amountMinor, 10), nil
	}
	return fmt.Sprintf("%d.%02d", amountMinor/100, amountMinor%100), nil
}

func decimalToMinor(decimal, currency string) (int64, error) {
	trimmed := strings.TrimSpace(decimal)
	if trimmed == "" {
		return 0, fmt.Errorf("payway: empty amount")
	}
	if strings.EqualFold(currency, "KHR") {
		return strconv.ParseInt(trimmed, 10, 64)
	}
	whole, frac, _ := strings.Cut(trimmed, ".")
	wholeValue, err := strconv.ParseInt(whole, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("payway: invalid amount %q: %w", decimal, err)
	}
	for len(frac) < 2 {
		frac += "0"
	}
	fracValue, err := strconv.ParseInt(frac[:2], 10, 64)
	if err != nil {
		return 0, fmt.Errorf("payway: invalid amount %q: %w", decimal, err)
	}
	return wholeValue*100 + fracValue, nil
}
