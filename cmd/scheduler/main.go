// Command scheduler triggers time-based work: subscription expiry, renewal
// reminders, channel membership sync, scheduled channel posts, payment
// reconciliation and cleanup.
//
// Every task it triggers is idempotent and safe to re-run; the task list lives in
// the wiring layer so this process only decides *when* to call them
// (ARCHITECTURE.md §4, CONVENTIONS.md §12).
package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Jame2026/ScholarBot/cmd/internal/wiring"
)

// tickInterval is how often the scheduler checks which task is due. Each task
// carries its own period, which keeps the schedule readable and lets a slow task
// finish without skewing the others.
const tickInterval = 30 * time.Second

func main() {
	if err := run(); err != nil {
		slog.Error("scheduler: fatal", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	container, err := wiring.New(ctx)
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
	tasks := container.SchedulerTasks()
	log.Info("scheduler: running", slog.Int("tasks", len(tasks)))

	ticker := time.NewTicker(tickInterval)
	defer ticker.Stop()

	lastRun := make(map[string]time.Time, len(tasks))
	for {
		now := time.Now()
		for _, task := range tasks {
			if now.Sub(lastRun[task.Name]) < time.Duration(task.Every) {
				continue
			}
			lastRun[task.Name] = now
			if err := task.Run(ctx); err != nil {
				// A failing task is logged and retried on its next tick; it must not
				// stop the scheduler.
				log.ErrorContext(ctx, "scheduler: task failed",
					slog.String("task", task.Name), slog.String("error", err.Error()))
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
