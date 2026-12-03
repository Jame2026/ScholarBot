package payments

import "strconv"

const timestampLayout = "2006-01-02T15:04:05Z07:00"

// CheckoutResource is what the checkout screen renders: the order plus the way
// to pay it. The QR payload is raw data the client renders into an image; no
// backend HTML is ever injected into a page.
type CheckoutResource struct {
	OrderPublicID string         `json:"order_public_id"`
	Status        string         `json:"status"`
	Currency      string         `json:"currency"`
	AmountMinor   int64          `json:"amount_minor"`
	ExpiresAt     string         `json:"expires_at"`
	Provider      string         `json:"provider"`
	PaymentURL    string         `json:"payment_url,omitempty"`
	QRPayload     string         `json:"qr_payload,omitempty"`
	Method        string         `json:"method,omitempty"`
}

// OrderStatusResource is the polling payload. status is authoritative: the
// frontend treats paid only when the backend says so.
type OrderStatusResource struct {
	OrderPublicID string  `json:"order_public_id"`
	Status        string  `json:"status"`
	Currency      string  `json:"currency"`
	AmountMinor   int64   `json:"amount_minor"`
	ExpiresAt     string  `json:"expires_at"`
	PaidAt        *string `json:"paid_at,omitempty"`
	Provider      string  `json:"provider,omitempty"`
	ProviderRef   string  `json:"provider_ref,omitempty"`
}

// RefundResource is the staff view of a refund.
type RefundResource struct {
	ID          string  `json:"id"`
	AmountMinor int64   `json:"amount_minor"`
	Reason      string  `json:"reason"`
	Status      string  `json:"status"`
	ProviderRef *string `json:"provider_ref,omitempty"`
	CreatedAt   string  `json:"created_at"`
}

// PaymentResource is the staff view of one gateway attempt.
type PaymentResource struct {
	ID          string  `json:"id"`
	Provider    string  `json:"provider"`
	ProviderRef string  `json:"provider_ref"`
	Method      *string `json:"method,omitempty"`
	Currency    string  `json:"currency"`
	AmountMinor int64   `json:"amount_minor"`
	Status      string  `json:"status"`
	PaidAt      *string `json:"paid_at,omitempty"`
}

// AdminOrderResource is the staff order detail.
type AdminOrderResource struct {
	OrderPublicID  string            `json:"order_public_id"`
	UserPublicID   string            `json:"user_public_id"`
	Status         string            `json:"status"`
	Currency       string            `json:"currency"`
	AmountMinor    int64             `json:"amount_minor"`
	ExpiresAt      string            `json:"expires_at"`
	CreatedAt      string            `json:"created_at"`
	Payments       []PaymentResource `json:"payments"`
	Refunds        []RefundResource  `json:"refunds"`
}

// ToCheckoutResource shapes a checkout result for the API.
func ToCheckoutResource(result *CheckoutResult) CheckoutResource {
	if result == nil || result.Order == nil {
		return CheckoutResource{}
	}
	return CheckoutResource{
		OrderPublicID: result.Order.PublicID,
		Status:        result.Order.Status,
		Currency:      result.Order.Currency,
		AmountMinor:   result.Order.AmountMinor,
		ExpiresAt:     result.Order.ExpiresAt.UTC().Format(timestampLayout),
		Provider:      result.Provider,
		PaymentURL:    result.Charge.PaymentURL,
		QRPayload:     result.Charge.QRPayload,
		Method:        result.Charge.Method,
	}
}

// ToOrderStatusResource shapes the polling response.
func ToOrderStatusResource(order *Order, orderPayments []Payment) OrderStatusResource {
	if order == nil {
		return OrderStatusResource{}
	}
	resource := OrderStatusResource{
		OrderPublicID: order.PublicID,
		Status:        order.Status,
		Currency:      order.Currency,
		AmountMinor:   order.AmountMinor,
		ExpiresAt:     order.ExpiresAt.UTC().Format(timestampLayout),
	}
	// The most recent payment describes how the order was (or will be) paid.
	if len(orderPayments) > 0 {
		latest := orderPayments[len(orderPayments)-1]
		resource.Provider = latest.Provider
		resource.ProviderRef = latest.ProviderRef
		if latest.PaidAt != nil {
			paidAt := latest.PaidAt.UTC().Format(timestampLayout)
			resource.PaidAt = &paidAt
		}
	}
	return resource
}

// ToPaymentResource shapes a payment row.
func ToPaymentResource(payment Payment) PaymentResource {
	resource := PaymentResource{
		ID:          formatIDStr(payment.ID),
		Provider:    payment.Provider,
		ProviderRef: payment.ProviderRef,
		Method:      payment.Method,
		Currency:    payment.Currency,
		AmountMinor: payment.AmountMinor,
		Status:      payment.Status,
	}
	if payment.PaidAt != nil {
		paidAt := payment.PaidAt.UTC().Format(timestampLayout)
		resource.PaidAt = &paidAt
	}
	return resource
}

// ToRefundResource shapes a refund row.
func ToRefundResource(refund Refund) RefundResource {
	return RefundResource{
		ID:          formatIDStr(refund.ID),
		AmountMinor: refund.AmountMinor,
		Reason:      refund.Reason,
		Status:      refund.Status,
		ProviderRef: refund.ProviderRef,
		CreatedAt:   refund.CreatedAt.UTC().Format(timestampLayout),
	}
}

// ToAdminOrderResource shapes an order with its payments and refunds.
func ToAdminOrderResource(order *Order, orderPayments []Payment, refunds []Refund, userPublicID string) AdminOrderResource {
	if order == nil {
		return AdminOrderResource{}
	}
	resource := AdminOrderResource{
		OrderPublicID: order.PublicID,
		UserPublicID:  userPublicID,
		Status:        order.Status,
		Currency:      order.Currency,
		AmountMinor:   order.AmountMinor,
		ExpiresAt:     order.ExpiresAt.UTC().Format(timestampLayout),
		CreatedAt:     order.CreatedAt.UTC().Format(timestampLayout),
		Payments:      make([]PaymentResource, 0, len(orderPayments)),
		Refunds:       make([]RefundResource, 0, len(refunds)),
	}
	for _, payment := range orderPayments {
		resource.Payments = append(resource.Payments, ToPaymentResource(payment))
	}
	for _, refund := range refunds {
		resource.Refunds = append(resource.Refunds, ToRefundResource(refund))
	}
	return resource
}


// formatIDStr renders an internal id for API output.
func formatIDStr(id int64) string { return strconv.FormatInt(id, 10) }
