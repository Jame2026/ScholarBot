package controllers

import (
	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/requests"
	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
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
	body, ok := bind[requests.CreateOrderRequest](c)
	if !ok {
		return
	}

	result, err := h.orders.CreateCheckout(c.Request.Context(), payments.CreateOrderInput{
		UserID:         actor.UserID,
		PlanPriceID:    body.PlanPriceID,
		Provider:       body.Provider,
		Method:         body.Method,
		ReturnURL:      body.ReturnURL,
		IdempotencyKey: resources.IdempotencyKey(c),
	})
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.Created(c, resources.ToCheckoutResource(result))
}

// Show returns an order owned by the caller, for checkout status polling.
// Ownership is enforced in the service so another student's order id is
// indistinguishable from a missing one.
func (h *OrderController) Show(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	publicID, ok := resources.ParamPublicID(c, "orderId")
	if !ok {
		resources.Fail(c, h.deps.Log, apperrors.Validation("invalid order id"))
		return
	}
	order, orderPayments, err := h.orders.OrderForUser(c.Request.Context(), publicID, actor.UserID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	// Status is the single source of truth for payment success: never a redirect
	// or a return URL, per FRONTEND_ARCHITECTURE.md §9.3.
	c.Header("Cache-Control", "no-store")
	resources.OK(c, resources.ToOrderStatusResource(order, orderPayments))
}

// Cancel abandons an unpaid order.
func (h *OrderController) Cancel(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	publicID, ok := resources.ParamPublicID(c, "orderId")
	if !ok {
		resources.Fail(c, h.deps.Log, apperrors.Validation("invalid order id"))
		return
	}
	if err := h.orders.CancelOrder(c.Request.Context(), publicID, actor.UserID); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.NoContent(c)
}
