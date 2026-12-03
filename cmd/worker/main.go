// Command worker executes background jobs.
//
// Heavy or slow work never runs in a request path: ingestion, embeddings, tutor
// answers, payment-webhook processing, notifications and channel syncing are all
// queued by the api/bot processes and handled here. Every handler is registered
// in one place and must be idempotent, because delivery is at-least-once.
package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Jame2026/ScholarBot/internal/app"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
	"github.com/Jame2026/ScholarBot/internal/worker"
)

func main() {
	if err := run(); err != nil {
		slog.Error("worker: fatal", slog.String("error", err.Error()))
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
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if closeErr := container.Close(shutdownCtx); closeErr != nil {
			container.Log.Error("worker: shutdown cleanup failed", slog.String("error", closeErr.Error()))
		}
	}()

	handlers := worker.New(container)
	if err := handlers.Register(container.Queue); err != nil {
		return err
	}
	if err := container.Queue.Start(ctx); err != nil {
		return err
	}

	container.Log.Info("worker: running",
		slog.Int("handlers", len(handlers.Names())),
		slog.Any("jobs", handlers.Names()),
	)

	<-ctx.Done()
	container.Log.Info("worker: shutting down")
	return nil
}

// ensure the queue job names stay referenced in this process.
var _ = queue.JobPaymentWebhook
