package wiring

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/Jame2026/ScholarBot/internal/modules/ai/jobs"
	billingjobs "github.com/Jame2026/ScholarBot/internal/modules/billing/jobs"
	ingestionjobs "github.com/Jame2026/ScholarBot/internal/modules/ingestion/jobs"
	notificationsjobs "github.com/Jame2026/ScholarBot/internal/modules/notifications/jobs"
	paymentsjobs "github.com/Jame2026/ScholarBot/internal/modules/payments/jobs"
	telegramjobs "github.com/Jame2026/ScholarBot/internal/modules/telegram/jobs"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// Registrar is implemented by each module's job handler set. The worker process
// registers them all; no module needs to know the others exist.
type Registrar interface {
	Register(q queue.Queue) error
}

// JobRegistrars returns every module's background handler set.
//
// Handlers live in `<module>/jobs/` (ARCHITECTURE.md §5) and are listed here so the
// set of jobs a worker can run is auditable in one place.
func (c *Container) JobRegistrars() []Registrar {
	return []Registrar{
		paymentsjobs.WebhookHandler{Payments: c.Payments},
		jobs.AnswerHandler{Tutor: c.AI},
		jobs.EmbedHandler{Tutor: c.AI, Logger: c.Log},
		notificationsjobs.SendHandler{Notifications: c.Notifications},
		ingestionjobs.RunHandler{Ingestion: c.Ingestion, Logger: c.Log},
		telegramjobs.ChannelHandler{Telegram: c.TelegramSvc, Logger: c.Log},
		billingjobs.ExpiryHandler{Billing: c.Billing, Logger: c.Log, Limit: 200},
	}
}

// RegisterJobs binds every module handler to the queue and reports the names, so
// worker startup can log exactly what it will run.
func (c *Container) RegisterJobs(q queue.Queue) ([]string, error) {
	registrars := c.JobRegistrars()
	for _, registrar := range registrars {
		if err := registrar.Register(q); err != nil {
			return nil, fmt.Errorf("wiring: register jobs: %w", err)
		}
	}
	names := make([]string, 0, len(registrars))
	for _, registrar := range registrars {
		names = append(names, fmt.Sprintf("%T", registrar))
	}
	return names, nil
}

// SchedulerTasks returns the time-based work the scheduler process runs.
//
// Each task is idempotent and safe to re-run; the scheduler only decides when to
// call them (CONVENTIONS.md §12).
func (c *Container) SchedulerTasks() []ScheduledTask {
	log := c.Log
	return []ScheduledTask{
		{
			Name:  "expire-subscriptions",
			Every: 10 * 60 * 1e9, // 10 minutes
			Run: func(ctx context.Context) error {
				affected, err := c.Billing.RunExpirySweep(ctx, 200)
				if err != nil {
					return err
				}
				log.InfoContext(ctx, "scheduler: expired subscriptions", slog.Int("count", affected))
				return nil
			},
		},
		{
			Name:  "renewal-reminders",
			Every: 6 * 60 * 60 * 1e9, // 6 hours
			Run: func(ctx context.Context) error {
				queued, err := c.Notifications.NotifySubscriptionExpiring(ctx, 72*60*60*1e9, 200)
				if err != nil {
					return err
				}
				log.InfoContext(ctx, "scheduler: queued renewal reminders", slog.Int("count", queued))
				return nil
			},
		},
		{
			Name:  "reconcile-payments",
			Every: 5 * 60 * 1e9, // 5 minutes
			Run: func(ctx context.Context) error {
				reconciled, err := c.Payments.Reconcile(ctx, 100)
				if err != nil {
					return err
				}
				webhooks, err := c.Payments.ProcessPendingWebhooks(ctx, 50)
				if err != nil {
					return err
				}
				expired, err := c.Payments.ExpireStaleOrders(ctx, 100)
				if err != nil {
					return err
				}
				log.InfoContext(ctx, "scheduler: payment maintenance",
					slog.Int("reconciled", reconciled),
					slog.Int("webhooks", webhooks),
					slog.Int("expired_orders", expired),
				)
				return nil
			},
		},
		{
			Name:  "channel-sync",
			Every: 30 * 60 * 1e9, // 30 minutes
			Run: func(ctx context.Context) error {
				removed, err := c.TelegramSvc.SyncChannelMembers(ctx)
				if err != nil {
					return err
				}
				if removed > 0 {
					log.InfoContext(ctx, "scheduler: removed lapsed channel members", slog.Int("count", removed))
				}
				return nil
			},
		},
		{
			Name:  "channel-posts",
			Every: 60 * 1e9, // 1 minute
			Run: func(ctx context.Context) error {
				sent, err := c.TelegramSvc.DispatchDueChannelPosts(ctx, 20)
				if err != nil {
					return err
				}
				if sent > 0 {
					log.InfoContext(ctx, "scheduler: dispatched channel posts", slog.Int("count", sent))
				}
				return nil
			},
		},
		{
			Name:  "notification-retry",
			Every: 2 * 60 * 1e9, // 2 minutes
			Run: func(ctx context.Context) error {
				sent, blocked, failed, err := c.Notifications.DispatchDue(ctx, 100)
				if err != nil {
					return err
				}
				if sent+blocked+failed > 0 {
					log.InfoContext(ctx, "scheduler: notification retry",
						slog.Int("sent", sent), slog.Int("blocked", blocked), slog.Int("failed", failed))
				}
				return nil
			},
		},
		{
			Name:  "cleanup",
			Every: 60 * 60 * 1e9, // 1 hour
			Run: func(ctx context.Context) error {
				if _, err := c.TelegramSvc.PurgeExpiredStates(ctx); err != nil {
					return err
				}
				_, err := c.Identity.PurgeExpiredTokens(ctx)
				return err
			},
		},
	}
}

// ScheduledTask is one recurring job the scheduler runs.
type ScheduledTask struct {
	Name  string
	Every int64 // nanoseconds
	Run   func(ctx context.Context) error
}
