package controllers

import (
	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/http/httpx"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

// OrderController handles checkout and payment-status polling.
type OrderController struct {
	Base
	orders payments.Service
}

// NewOrderController builds the order controller.
func NewOrderController(base Base, orders payments.Service) *OrderController {
	return &OrderController{Base: base, orders: orders}
}

// Create starts a checkout: it creates the order, asks the gateway for a charge
// and returns the payment link or QR payload.
//
// The amount always comes from the backend price table; a client-supplied amount
// is never accepted. An Idempotency-Key header makes a retried tap safe.
func (h *OrderController) Create(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	body, ok := bind[createOrderBody](c)
	if !ok {
		return
	}

	result, err := h.orders.CreateCheckout(c.Request.Context(), payments.CreateOrderInput{
		UserID:         actor.UserID,
		PlanPriceID:    body.PlanPriceID,
		Provider:       body.Provider,
		Method:         body.Method,
		ReturnURL:      body.ReturnURL,
		IdempotencyKey: httpx.IdempotencyKey(c),
	})
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.Created(c, payments.ToCheckoutResource(result))
}

// Show returns an order owned by the caller, for checkout status polling.
// Ownership is enforced in the service so another student's order id is
// indistinguishable from a missing one.
func (h *OrderController) Show(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	publicID, ok := httpx.ParamPublicID(c, "orderId")
	if !ok {
		httpx.Fail(c, h.deps.Log, apperrors.Validation("invalid order id"))
		return
	}
	order, orderPayments, err := h.orders.OrderForUser(c.Request.Context(), publicID, actor.UserID)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	// Status is the single source of truth for payment success: never a redirect
	// or a return URL, per FRONTEND_ARCHITECTURE.md §9.3.
	c.Header("Cache-Control", "no-store")
	httpx.OK(c, payments.ToOrderStatusResource(order, orderPayments))
}

// Cancel abandons an unpaid order.
func (h *OrderController) Cancel(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	publicID, ok := httpx.ParamPublicID(c, "orderId")
	if !ok {
		httpx.Fail(c, h.deps.Log, apperrors.Validation("invalid order id"))
		return
	}
	if err := h.orders.CancelOrder(c.Request.Context(), publicID, actor.UserID); err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.NoContent(c)
}

// createOrderBody is the validated checkout payload.
type createOrderBody struct {
	PlanPriceID int64  `json:"plan_price_id"`
	Provider    string `json:"provider"`
	Method      string `json:"method"`
	ReturnURL   string `json:"return_url"`
}

// Validate checks the checkout payload.
func (b createOrderBody) Validate() error {
	problems := map[string]string{}
	if b.PlanPriceID <= 0 {
		problems["plan_price_id"] = "plan_price_id is required"
	}
	if len(b.Provider) > 32 {
		problems["provider"] = "provider name is too long"
	}
	if len(b.ReturnURL) > 2048 {
		problems["return_url"] = "return_url is too long"
	}
	if len(problems) == 0 {
		return nil
	}
	details := make(map[string]any, len(problems))
	for field, message := range problems {
		details[field] = message
	}
	return apperrors.Validation("request validation failed").WithDetails(details)
}
