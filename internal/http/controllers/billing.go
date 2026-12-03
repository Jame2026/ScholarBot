package controllers

import (
	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/http/httpx"
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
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
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "public, max-age=60")
	httpx.OK(c, billing.ToPlanResources(plans, prices, entitlements))
}

// Me returns the authenticated student's profile.
func (h *BillingController) Me(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	user, err := h.deps.Identity.GetByID(c.Request.Context(), actor.UserID)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, identity.ToProfileResponse(user))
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
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, billing.ToEntitlementsResource(entitlements))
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
			httpx.OK(c, nil)
			return
		}
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, billing.ToSubscriptionResource(subscription))
}

// CancelSubscription schedules cancellation at the end of the current period.
func (h *BillingController) CancelSubscription(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	subscription, err := h.deps.Billing.SubscriptionFor(c.Request.Context(), actor.UserID)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	updated, err := h.deps.Billing.Cancel(c.Request.Context(), subscription.ID, "requested by student")
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, billing.ToSubscriptionResource(updated))
}

// UpdateProfile changes the student-editable profile fields.
func (h *BillingController) UpdateProfile(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	body, ok := bind[updateProfileBody](c)
	if !ok {
		return
	}
	user, err := h.deps.Identity.UpdateProfile(c.Request.Context(), actor.UserID, body.DisplayName, body.GradeID, body.Locale)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, identity.ToProfileResponse(user))
}

// updateProfileBody is the validated profile update payload.
type updateProfileBody struct {
	DisplayName string `json:"display_name"`
	GradeID     *int64 `json:"grade_id"`
	Locale      string `json:"locale"`
}

// Validate checks the profile payload.
func (b *updateProfileBody) Validate() error {
	problems := map[string]string{}
	if b.Locale != "" && b.Locale != "km" && b.Locale != "en" {
		problems["locale"] = "must be km or en"
	}
	if len(b.DisplayName) > 512 {
		problems["display_name"] = "display_name is too long"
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
