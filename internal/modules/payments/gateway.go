package payments

import (
	"context"
	"fmt"
	"net/http"
	"time"
)

// ChargeInput is everything a gateway needs to create a charge. Amounts are
// integer minor units; adapters never convert to floats.
type ChargeInput struct {
	OrderPublicID  string
	AmountMinor    int64
	Currency       string
	Description    string
	Method         string
	ReturnURL      string
	IdempotencyKey string
	// Metadata is echoed back by the gateway and stored for reconciliation.
	Metadata map[string]string
}

// ChargeResult is what the frontend needs to render a payment link or QR.
type ChargeResult struct {
	ProviderRef string
	// PaymentURL is a hosted gateway page when the provider offers one.
	PaymentURL string
	// QRPayload is the raw payment string a QR renderer encodes (never HTML).
	QRPayload string
	Method     string
	ExpiresAt  time.Time
	Raw        []byte
}

// ChargeStatus is the authoritative gateway view of a charge, used for
// reconciliation and for "did this actually get paid" checks.
type ChargeStatus struct {
	ProviderRef string
	Paid        bool
	Failed      bool
	AmountMinor int64
	Currency    string
	PaidAt      *time.Time
	Raw         []byte
}

// WebhookEvent is a verified gateway callback.
type WebhookEvent struct {
	EventID     string
	ProviderRef string
	Paid        bool
	Failed      bool
	AmountMinor int64
	Currency    string
	PaidAt      *time.Time
	Raw         []byte
}

// RefundInput describes a refund request.
type RefundInput struct {
	ProviderRef string
	AmountMinor int64
	Currency    string
	Reason      string
}

// RefundResult is the gateway response to a refund.
type RefundResult struct {
	ProviderRef string
	Succeeded   bool
	Raw         []byte
}

// Gateway is the provider-agnostic payment boundary from ARCHITECTURE.md §8.4.
// Provider SDKs live only inside adapters/; the rest of the code sees this
// interface, so adding a provider means adding an adapter and config.
type Gateway interface {
	Name() string
	CreateCharge(ctx context.Context, in ChargeInput) (ChargeResult, error)
	GetCharge(ctx context.Context, providerRef string) (ChargeStatus, error)
	VerifyWebhook(headers http.Header, body []byte) (WebhookEvent, error)
	Refund(ctx context.Context, in RefundInput) (RefundResult, error)
}

// GatewayRegistry resolves the configured adapter for a provider name.
type GatewayRegistry interface {
	Get(provider string) (Gateway, error)
	Default() (Gateway, error)
	Names() []string
}

// ErrUnknownProvider is returned when a provider is not configured.
type ErrUnknownProvider struct {
	Provider string
}

// Error implements the error interface.
func (e ErrUnknownProvider) Error() string {
	return fmt.Sprintf("payments: provider %q is not configured", e.Provider)
}

// Registry is the default GatewayRegistry implementation.
type Registry struct {
	gateways map[string]Gateway
	order    []string
}

// NewRegistry builds a registry from the configured adapters.
func NewRegistry(gateways []Gateway) *Registry {
	registry := &Registry{gateways: make(map[string]Gateway, len(gateways))}
	for _, gateway := range gateways {
		if gateway == nil {
			continue
		}
		registry.gateways[gateway.Name()] = gateway
		registry.order = append(registry.order, gateway.Name())
	}
	return registry
}

// Get returns the adapter for a provider.
func (r *Registry) Get(provider string) (Gateway, error) {
	gateway, ok := r.gateways[provider]
	if !ok {
		return nil, ErrUnknownProvider{Provider: provider}
	}
	return gateway, nil
}

// Default returns the first configured adapter, which the wiring sets to the
// configured default provider.
func (r *Registry) Default() (Gateway, error) {
	if len(r.order) == 0 {
		return nil, ErrUnknownProvider{Provider: "<none>"}
	}
	return r.gateways[r.order[0]], nil
}

// Names lists the configured providers.
func (r *Registry) Names() []string {
	out := make([]string, len(r.order))
	copy(out, r.order)
	return out
}
