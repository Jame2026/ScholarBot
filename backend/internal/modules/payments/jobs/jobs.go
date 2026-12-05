// Package jobs registers the payments module's background handlers.
package jobs

import (
	"context"
	"fmt"

	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// WebhookPayload identifies the persisted webhook row to apply. Only the id
// travels in the job: the row already holds the verified raw payload.
type WebhookPayload struct {
	WebhookEventID int64 `json:"webhook_event_id"`
}

// WebhookHandler applies queued gateway callbacks.
type WebhookHandler struct {
	Payments payments.Service
}

// Register binds the payment webhook job to the queue.
func (h WebhookHandler) Register(q queue.Queue) error {
	if err := q.Register(queue.JobPaymentWebhook, h.HandleWebhook); err != nil {
		return fmt.Errorf("payments jobs: register webhook processing: %w", err)
	}
	return nil
}

// HandleWebhook applies one persisted webhook event. Processing is idempotent and
// verifies the amount against the order before activating anything, so a replayed
// delivery cannot double-activate a subscription.
func (h WebhookHandler) HandleWebhook(ctx context.Context, job queue.Job) error {
	var payload WebhookPayload
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.WebhookEventID == 0 {
		return fmt.Errorf("payments jobs: webhook job has no webhook_event_id")
	}
	return h.Payments.ProcessWebhookEvent(ctx, payload.WebhookEventID)
}
