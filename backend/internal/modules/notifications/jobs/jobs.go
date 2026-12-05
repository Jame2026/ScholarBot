// Package jobs registers the notifications module's background handlers.
package jobs

import (
	"context"
	"fmt"

	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// SendPayload identifies the outbox row to deliver.
type SendPayload struct {
	OutboxID int64 `json:"outbox_id"`
}

// SendHandler delivers queued outbox messages.
type SendHandler struct {
	Notifications notifications.Service
}

// Register binds the notification delivery job to the queue.
func (h SendHandler) Register(q queue.Queue) error {
	if err := q.Register(queue.JobNotificationSend, h.HandleSend); err != nil {
		return fmt.Errorf("notifications jobs: register delivery: %w", err)
	}
	return nil
}

// HandleSend delivers one message, applying retry/backoff and stopping on a
// blocked recipient.
func (h SendHandler) HandleSend(ctx context.Context, job queue.Job) error {
	var payload SendPayload
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.OutboxID == 0 {
		return fmt.Errorf("notifications jobs: delivery job has no outbox_id")
	}
	return h.Notifications.DispatchOne(ctx, payload.OutboxID)
}
