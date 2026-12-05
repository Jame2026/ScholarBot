// Command worker executes background jobs.
//
// Heavy or slow work never runs in a request path: ingestion, embeddings, tutor
// answers, payment-webhook processing, notifications and channel syncing are all
// queued by the api/bot processes and handled here. The handler sets live in
// `<module>/jobs/`; this process only registers them (ARCHITECTURE.md §4).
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

func main() {
	if err := run(); err != nil {
		slog.Error("worker: fatal", slog.String("error", err.Error()))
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
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if closeErr := container.Close(shutdownCtx); closeErr != nil {
			container.Log.Error("worker: shutdown cleanup failed", slog.String("error", closeErr.Error()))
		}
	}()

	names, err := container.RegisterJobs(container.Queue)
	if err != nil {
		return err
	}
	if err := container.Queue.Start(ctx); err != nil {
		return err
	}

	container.Log.Info("worker: running",
		slog.Int("handler_sets", len(names)),
		slog.Any("handlers", names),
	)

	<-ctx.Done()
	container.Log.Info("worker: shutting down")
	return nil
}
