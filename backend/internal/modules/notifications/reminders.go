package notifications

import (
	"context"
	"fmt"
	"time"
)

// ExpiringSubscription is the slice of a subscription the reminder job needs.
// The notifications module defines its own type rather than importing billing,
// so the dependency runs through an adapter in the wiring layer.
type ExpiringSubscription struct {
	UserID   int64
	PublicID string
}

// SubscriptionLister lists subscriptions that are about to end. The billing
// module implements it through an adapter.
type SubscriptionLister interface {
	ExpiringSoon(ctx context.Context, from, to time.Time, limit int) ([]ExpiringSubscription, error)
}

// NotifySubscriptionExpiring queues a renewal reminder for every subscription
// ending inside the window.
//
// Each reminder carries a dedupe key of subscription plus day, so a scheduler
// rerun cannot spam a student with the same reminder twice in one day.
func (s *service) NotifySubscriptionExpiring(ctx context.Context, within time.Duration, limit int) (int, error) {
	if s.subscriptions == nil {
		return 0, ErrTemplateMissing
	}
	now := s.clock.Now()
	subscriptions, err := s.subscriptions.ExpiringSoon(ctx, now, now.Add(within), limit)
	if err != nil {
		return 0, err
	}

	queued := 0
	for _, subscription := range subscriptions {
		dedupeKey := fmt.Sprintf("expiring:%s:%s", subscription.PublicID, now.Format("2006-01-02"))
		if _, enqueueErr := s.Enqueue(ctx, SendRequest{
			UserID:      subscription.UserID,
			TemplateKey: TemplateSubscriptionExpiring,
			Payload:     map[string]any{"subscription_id": subscription.PublicID},
			DedupeKey:   dedupeKey,
		}); enqueueErr != nil {
			s.log.WarnContext(ctx, "notifications: failed to queue expiry reminder",
				"subscription", subscription.PublicID, "error", enqueueErr.Error())
			continue
		}
		queued++
	}
	return queued, nil
}
