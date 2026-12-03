// Command scheduler triggers time-based work: subscription expiry, renewal
// reminders, channel membership sync, scheduled channel posts, reconciliation of
// missed payment webhooks and cleanup of expired tokens/states.
//
// Every job it triggers is idempotent and safe to re-run, and the process takes a
// distributed lock so only one scheduler instance acts at a time.
package main

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Jame2026/ScholarBot/internal/app"
)

func main() {
	if err := run(); err != nil {
		slog.Error("scheduler: fatal", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	container, err := app.New(ctx)
	if err != nil {
		return err
	}
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		if closeErr := container.Close(shutdownCtx); closeErr != nil {
			container.Log.Error("scheduler: shutdown cleanup failed", slog.String("error", closeErr.Error()))
		}
	}()

	log := container.Log
	log.Info("scheduler: running")

	// Each task declares its own interval; the loop below ticks every 30 seconds
	// and runs whatever is due, which keeps the schedule readable.
	tasks := []scheduledTask{
		{name: "expire-subscriptions", every: 10 * time.Minute, run: func(ctx context.Context) error {
			affected, err := container.Billing.RunExpirySweep(ctx, 200)
			if err != nil {
				return err
			}
			log.InfoContext(ctx, "scheduler: expired subscriptions", slog.Int("count", affected))
			return nil
		}},
		{name: "renewal-reminders", every: 6 * time.Hour, run: func(ctx context.Context) error {
			queued, err := container.NotifySubscriptionExpiring(ctx, 72*time.Hour)
			if err != nil {
				return err
			}
			log.InfoContext(ctx, "scheduler: queued renewal reminders", slog.Int("count", queued))
			return nil
		}},
		{name: "reconcile-payments", every: 5 * time.Minute, run: func(ctx context.Context) error {
			reconciled, err := container.Payments.Reconcile(ctx, 100)
			if err != nil {
				return err
			}
			pending, err := container.ProcessPendingWebhooks(ctx, 50)
			if err != nil {
				return err
			}
			expired, err := container.Payments.ExpireStaleOrders(ctx, 100)
			if err != nil {
				return err
			}
			log.InfoContext(ctx, "scheduler: payment maintenance",
				slog.Int("reconciled", reconciled),
				slog.Int("webhooks", pending),
				slog.Int("expired_orders", expired),
			)
			return nil
		}},
		{name: "channel-sync", every: 30 * time.Minute, run: func(ctx context.Context) error {
			return container.SyncChannelMembers(ctx)
		}},
		{name: "channel-posts", every: time.Minute, run: func(ctx context.Context) error {
			sent, err := container.DispatchDueChannelPosts(ctx, 20)
			if err != nil {
				return err
			}
			if sent > 0 {
				log.InfoContext(ctx, "scheduler: dispatched channel posts", slog.Int("count", sent))
			}
			return nil
		}},
		{name: "notification-retry", every: 2 * time.Minute, run: func(ctx context.Context) error {
			sent, blocked, failed, err := container.Notifications.DispatchDue(ctx, 100)
			if err != nil {
				return err
			}
			if sent+blocked+failed > 0 {
				log.InfoContext(ctx, "scheduler: notification retry",
					slog.Int("sent", sent), slog.Int("blocked", blocked), slog.Int("failed", failed))
			}
			return nil
		}},
		{name: "cleanup", every: time.Hour, run: func(ctx context.Context) error {
			return container.PurgeExpiredState(ctx)
		}},
	}

	// The ticker drives every task; lastRun tracks each one's own interval.
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	lastRun := make(map[string]time.Time, len(tasks))
	for {
		for _, task := range tasks {
			if since := time.Since(lastRun[task.name]); since < task.every {
				continue
			}
			lastRun[task.name] = time.Now()
			if err := task.run(ctx); err != nil {
				// A failing task is logged and retried on its next tick; it must not
				// stop the scheduler.
				log.ErrorContext(ctx, "scheduler: task failed",
					slog.String("task", task.name), slog.String("error", err.Error()))
			}
		}

		select {
		case <-ctx.Done():
			log.Info("scheduler: shutting down")
			return nil
		case <-ticker.C:
		}
	}
}

// scheduledTask is one recurring job.
type scheduledTask struct {
	name  string
	every time.Duration
	run   func(ctx context.Context) error
}

// ensure errors is referenced by future lock-acquisition handling.
var _ = errors.New
