package controllers

import (
	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/requests"
	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// BillingController serves plans, the student's subscription and entitlements.
type BillingController struct {
	Base
}

// NewBillingController builds the billing controller.
func NewBillingController(base Base) *BillingController { return &BillingController{Base: base} }

// Plans lists active plans with prices and default entitlements. Prices are
// integer minor units; the client formats them with the shared money helper.
func (h *BillingController) Plans(c *gin.Context) {
	plans, prices, entitlements, err := h.deps.Billing.ListPlans(c.Request.Context())
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "public, max-age=60")
	resources.OK(c, resources.ToPlanResources(plans, prices, entitlements))
}

// Me returns the authenticated student's profile.
func (h *BillingController) Me(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	user, err := h.deps.Identity.GetByID(c.Request.Context(), actor.UserID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToOwnProfileResponse(user, actor.Roles, actor.Permissions))
}

// Entitlements returns the resolved capability set. The UI reads this and never
// re-implements plan logic, per FRONTEND_ARCHITECTURE.md §4.
func (h *BillingController) Entitlements(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	entitlements, err := h.deps.Billing.EntitlementsFor(c.Request.Context(), actor.UserID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToEntitlementsResource(entitlements))
}

// Subscription returns the student's live subscription, or a null payload when
// there is none (the free tier).
func (h *BillingController) Subscription(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	subscription, err := h.deps.Billing.SubscriptionFor(c.Request.Context(), actor.UserID)
	if err != nil {
		if apperrors.Is(err, apperrors.CodeNotFound) {
			resources.OK(c, nil)
			return
		}
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToSubscriptionResource(subscription))
}

// CancelSubscription schedules cancellation at the end of the current period.
func (h *BillingController) CancelSubscription(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	subscription, err := h.deps.Billing.SubscriptionFor(c.Request.Context(), actor.UserID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	updated, err := h.deps.Billing.Cancel(c.Request.Context(), subscription.ID, "requested by student")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToSubscriptionResource(updated))
}

// UpdateProfile changes the student-editable profile fields.
func (h *BillingController) UpdateProfile(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	body, ok := bind[requests.UpdateProfileRequest](c)
	if !ok {
		return
	}
	user, err := h.deps.Identity.UpdateProfile(c.Request.Context(), actor.UserID, body.DisplayName, body.GradeID, body.Locale)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToOwnProfileResponse(user, actor.Roles, actor.Permissions))
}
