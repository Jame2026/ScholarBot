package resources

import (
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

// CheckoutResource is what the checkout screen renders: the order plus the way to
// pay it. The QR payload is raw data the client renders into an image; no backend
// HTML is ever injected into a page.
type CheckoutResource struct {
	OrderPublicID string `json:"order_public_id"`
	Status        string `json:"status"`
	Currency      string `json:"currency"`
	AmountMinor   int64  `json:"amount_minor"`
	ExpiresAt     string `json:"expires_at"`
	Provider      string `json:"provider"`
	PaymentURL    string `json:"payment_url,omitempty"`
	QRPayload     string `json:"qr_payload,omitempty"`
	Method        string `json:"method,omitempty"`
}

// OrderStatusResource is the polling payload. `status` is authoritative: the
// frontend treats an order as paid only when the backend says so.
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

// RefundResource is the staff view of a refund.
type RefundResource struct {
	ID          string  `json:"id"`
	AmountMinor int64   `json:"amount_minor"`
	Reason      string  `json:"reason"`
	Status      string  `json:"status"`
	ProviderRef *string `json:"provider_ref,omitempty"`
	CreatedAt   string  `json:"created_at"`
}

// AdminOrderResource is the staff order detail.
type AdminOrderResource struct {
	OrderPublicID string            `json:"order_public_id"`
	UserPublicID  string            `json:"user_public_id"`
	Status        string            `json:"status"`
	Currency      string            `json:"currency"`
	AmountMinor   int64             `json:"amount_minor"`
	ExpiresAt     string            `json:"expires_at"`
	CreatedAt     string            `json:"created_at"`
	Payments      []PaymentResource `json:"payments"`
	Refunds       []RefundResource  `json:"refunds"`
}

// ToCheckoutResource shapes a checkout result for the API.
func ToCheckoutResource(result *payments.CheckoutResult) CheckoutResource {
	if result == nil || result.Order == nil {
		return CheckoutResource{}
	}
	return CheckoutResource{
		OrderPublicID: result.Order.PublicID,
		Status:        result.Order.Status,
		Currency:      result.Order.Currency,
		AmountMinor:   result.Order.AmountMinor,
		ExpiresAt:     formatTime(result.Order.ExpiresAt),
		Provider:      result.Provider,
		PaymentURL:    result.Charge.PaymentURL,
		QRPayload:     result.Charge.QRPayload,
		Method:        result.Charge.Method,
	}
}

// ToOrderStatusResource shapes the polling response.
func ToOrderStatusResource(order *payments.Order, orderPayments []payments.Payment) OrderStatusResource {
	if order == nil {
		return OrderStatusResource{}
	}
	resource := OrderStatusResource{
		OrderPublicID: order.PublicID,
		Status:        order.Status,
		Currency:      order.Currency,
		AmountMinor:   order.AmountMinor,
		ExpiresAt:     formatTime(order.ExpiresAt),
	}
	// The most recent payment describes how the order was (or will be) paid.
	if len(orderPayments) > 0 {
		latest := orderPayments[len(orderPayments)-1]
		resource.Provider = latest.Provider
		resource.ProviderRef = latest.ProviderRef
		resource.PaidAt = formatTimePtr(latest.PaidAt)
	}
	return resource
}

// ToPaymentResource shapes a payment row.
func ToPaymentResource(payment payments.Payment) PaymentResource {
	return PaymentResource{
		ID:          itoa(payment.ID),
		Provider:    payment.Provider,
		ProviderRef: payment.ProviderRef,
		Method:      payment.Method,
		Currency:    payment.Currency,
		AmountMinor: payment.AmountMinor,
		Status:      payment.Status,
		PaidAt:      formatTimePtr(payment.PaidAt),
	}
}

// ToRefundResource shapes a refund row.
func ToRefundResource(refund payments.Refund) RefundResource {
	return RefundResource{
		ID:          itoa(refund.ID),
		AmountMinor: refund.AmountMinor,
		Reason:      refund.Reason,
		Status:      refund.Status,
		ProviderRef: refund.ProviderRef,
		CreatedAt:   formatTime(refund.CreatedAt),
	}
}

// ToAdminOrderResource shapes an order with its payments and refunds.
func ToAdminOrderResource(order *payments.Order, orderPayments []payments.Payment, refunds []payments.Refund, userPublicID string) AdminOrderResource {
	if order == nil {
		return AdminOrderResource{}
	}
	resource := AdminOrderResource{
		OrderPublicID: order.PublicID,
		UserPublicID:  userPublicID,
		Status:        order.Status,
		Currency:      order.Currency,
		AmountMinor:   order.AmountMinor,
		ExpiresAt:     formatTime(order.ExpiresAt),
		CreatedAt:     formatTime(order.CreatedAt),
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

// AdminOrderSummaryResource is one row of the staff order list.
type AdminOrderSummaryResource struct {
	OrderPublicID string `json:"order_public_id"`
	Status        string `json:"status"`
	Currency      string `json:"currency"`
	AmountMinor   int64  `json:"amount_minor"`
	ExpiresAt     string `json:"expires_at"`
	CreatedAt     string `json:"created_at"`
}

// ToAdminOrderSummaryResources shapes a page of orders for staff.
func ToAdminOrderSummaryResources(orders []payments.Order) []AdminOrderSummaryResource {
	out := make([]AdminOrderSummaryResource, 0, len(orders))
	for i := range orders {
		out = append(out, AdminOrderSummaryResource{
			OrderPublicID: orders[i].PublicID,
			Status:        orders[i].Status,
			Currency:      orders[i].Currency,
			AmountMinor:   orders[i].AmountMinor,
			ExpiresAt:     formatTime(orders[i].ExpiresAt),
			CreatedAt:     formatTime(orders[i].CreatedAt),
		})
	}
	return out
}
