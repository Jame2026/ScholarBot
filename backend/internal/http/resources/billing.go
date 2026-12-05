package resources

import (
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
)

// PriceResource is a purchasable price. The amount stays in integer minor units
// and the client formats it with the shared money helper.
type PriceResource struct {
	ID            string `json:"id"`
	Currency      string `json:"currency"`
	AmountMinor   int64  `json:"amount_minor"`
	Interval      string `json:"interval"`
	IntervalCount int    `json:"interval_count"`
}

// EntitlementsResource is the resolved capability set exposed to clients. The UI
// reads this and never re-implements plan logic.
type EntitlementsResource struct {
	Limits map[string]int64 `json:"limits"`
	Flags  map[string]bool  `json:"flags"`
	Scopes map[string]any   `json:"scopes,omitempty"`
	Status string           `json:"status"`
	PlanID *string          `json:"plan_id,omitempty"`
}

// PlanResource is a subscription plan with its prices and default entitlements.
type PlanResource struct {
	ID           string               `json:"id"`
	Code         string               `json:"code"`
	NameKm       string               `json:"name_km"`
	NameEn       string               `json:"name_en"`
	Tier         string               `json:"tier"`
	Prices       []PriceResource      `json:"prices"`
	Entitlements EntitlementsResource `json:"entitlements"`
}

// SubscriptionResource is the student's subscription.
type SubscriptionResource struct {
	PublicID           string  `json:"public_id"`
	PlanID             string  `json:"plan_id"`
	PlanPriceID        string  `json:"plan_price_id"`
	Status             string  `json:"status"`
	CurrentPeriodStart *string `json:"current_period_start"`
	CurrentPeriodEnd   *string `json:"current_period_end"`
	CancelAtPeriodEnd  bool    `json:"cancel_at_period_end"`
	GraceUntil         *string `json:"grace_until"`
}

// SubscriptionEventResource is one entry of the subscription history shown to staff.
type SubscriptionEventResource struct {
	Type       string  `json:"type"`
	FromStatus *string `json:"from_status"`
	ToStatus   string  `json:"to_status"`
	Reason     *string `json:"reason"`
	CreatedAt  string  `json:"created_at"`
}

// ToPlanResources builds the public plan list. Entitlements are the plan's default
// set, which is what the pricing page advertises.
func ToPlanResources(plans []billing.Plan, prices []billing.PlanPrice, entitlements map[int64]billing.Entitlements) []PlanResource {
	pricesByPlan := make(map[int64][]PriceResource, len(plans))
	for _, price := range prices {
		pricesByPlan[price.PlanID] = append(pricesByPlan[price.PlanID], PriceResource{
			ID:            itoa(price.ID),
			Currency:      price.Currency,
			AmountMinor:   price.AmountMinor,
			Interval:      price.Interval,
			IntervalCount: price.IntervalCount,
		})
	}

	out := make([]PlanResource, 0, len(plans))
	for _, plan := range plans {
		resource := PlanResource{
			ID:     itoa(plan.ID),
			Code:   plan.Code,
			NameKm: plan.NameKm,
			NameEn: plan.NameEn,
			Tier:   plan.Tier,
			Prices: pricesByPlan[plan.ID],
		}
		if entitlements != nil {
			if set, ok := entitlements[plan.ID]; ok {
				resource.Entitlements = ToEntitlementsResource(set)
			}
		}
		if resource.Prices == nil {
			resource.Prices = []PriceResource{}
		}
		out = append(out, resource)
	}
	return out
}

// ToEntitlementsResource shapes the entitlement set for the API.
func ToEntitlementsResource(entitlements billing.Entitlements) EntitlementsResource {
	out := EntitlementsResource{
		Limits: map[string]int64{},
		Flags:  map[string]bool{},
		Scopes: entitlements.Scopes,
		Status: entitlements.Status,
	}
	for key, value := range entitlements.Limits {
		out.Limits[key] = value
	}
	for key, value := range entitlements.Flags {
		out.Flags[key] = value
	}
	if entitlements.PlanID != nil {
		planID := itoa(*entitlements.PlanID)
		out.PlanID = &planID
	}
	return out
}

// ToSubscriptionResource shapes a subscription for the API.
func ToSubscriptionResource(sub *billing.Subscription) SubscriptionResource {
	if sub == nil {
		return SubscriptionResource{}
	}
	return SubscriptionResource{
		PublicID:           sub.PublicID,
		PlanID:             itoa(sub.PlanID),
		PlanPriceID:        itoa(sub.PlanPriceID),
		Status:             sub.Status,
		CurrentPeriodStart: formatTimePtr(sub.CurrentPeriodStart),
		CurrentPeriodEnd:   formatTimePtr(sub.CurrentPeriodEnd),
		CancelAtPeriodEnd:  sub.CancelAtPeriodEnd,
		GraceUntil:         formatTimePtr(sub.GraceUntil),
	}
}

// ToSubscriptionResources shapes a page of subscriptions.
func ToSubscriptionResources(subscriptions []billing.Subscription) []SubscriptionResource {
	out := make([]SubscriptionResource, 0, len(subscriptions))
	for i := range subscriptions {
		out = append(out, ToSubscriptionResource(&subscriptions[i]))
	}
	return out
}

// ToSubscriptionEventResources shapes the event history.
func ToSubscriptionEventResources(events []billing.SubscriptionEvent) []SubscriptionEventResource {
	out := make([]SubscriptionEventResource, 0, len(events))
	for _, event := range events {
		out = append(out, SubscriptionEventResource{
			Type:       event.Type,
			FromStatus: event.FromStatus,
			ToStatus:   event.ToStatus,
			Reason:     event.Reason,
			CreatedAt:  formatTime(event.CreatedAt),
		})
	}
	return out
}
