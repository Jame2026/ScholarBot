// Package jobs registers the billing module's background handlers.
package jobs

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// ExpiryHandler runs the subscription expiry sweep.
type ExpiryHandler struct {
	Billing billing.Service
	Logger  *slog.Logger
	// Limit bounds how many subscriptions one sweep processes so a large backlog
	// cannot hold a worker slot indefinitely.
	Limit int
}

// Register binds the billing job to the queue.
func (h ExpiryHandler) Register(q queue.Queue) error {
	if err := q.Register(queue.JobSubscriptionExpiry, h.HandleExpiry); err != nil {
		return fmt.Errorf("billing jobs: register expiry sweep: %w", err)
	}
	return nil
}

// HandleExpiry expires canceled subscriptions whose period ended and past-due
// subscriptions whose grace window closed.
func (h ExpiryHandler) HandleExpiry(ctx context.Context, _ queue.Job) error {
	limit := h.Limit
	if limit <= 0 {
		limit = 200
	}
	affected, err := h.Billing.RunExpirySweep(ctx, limit)
	if err != nil {
		return err
	}
	if h.Logger != nil && affected > 0 {
		h.Logger.InfoContext(ctx, "billing jobs: expired subscriptions", slog.Int("count", affected))
	}
	return nil
}
