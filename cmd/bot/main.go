// Command bot receives Telegram webhook updates.
//
// It acknowledges every update quickly (well under a second) and offloads slow
// work to the queue: local or model latency never enters the webhook path
// (ARCHITECTURE.md §9).
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Jame2026/ScholarBot/cmd/internal/wiring"
	"github.com/Jame2026/ScholarBot/internal/routes"
)

func main() {
	if err := run(); err != nil {
		slog.Error("bot: fatal", slog.String("error", err.Error()))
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
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		if closeErr := container.Close(shutdownCtx); closeErr != nil {
			container.Log.Error("bot: shutdown cleanup failed", slog.String("error", closeErr.Error()))
		}
	}()

	if err := wiring.MustValidateEnv(container); err != nil {
		return err
	}

	cfg := container.Config

	// Register the webhook with Telegram once per environment. A failure here is
	// logged but not fatal: the receiver can still serve while an operator fixes the
	// URL or the token.
	if cfg.Telegram.WebhookURL != "" {
		if setter, ok := container.Bot.(interface {
			SetWebhook(ctx context.Context, url, secret string) error
		}); ok {
			if webhookErr := setter.SetWebhook(ctx, cfg.Telegram.WebhookURL, cfg.Telegram.WebhookSecret); webhookErr != nil {
				container.Log.Warn("bot: failed to register webhook", slog.String("error", webhookErr.Error()))
			} else {
				container.Log.Info("bot: webhook registered", slog.String("url", cfg.Telegram.WebhookURL))
			}
		}
	}

	server := &http.Server{
		Addr:              cfg.App.HTTP.Addr,
		Handler:           routes.NewBotEngine(container.RouteDeps()),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       cfg.App.HTTP.ReadTimeout,
		WriteTimeout:      cfg.App.HTTP.WriteTimeout,
		IdleTimeout:       cfg.App.HTTP.IdleTimeout,
	}

	serverErr := make(chan error, 1)
	go func() {
		container.Log.Info("bot: listening", slog.String("addr", cfg.App.HTTP.Addr))
		if listenErr := server.ListenAndServe(); listenErr != nil && !errors.Is(listenErr, http.ErrServerClosed) {
			serverErr <- listenErr
		}
	}()

	select {
	case err := <-serverErr:
		return err
	case <-ctx.Done():
		container.Log.Info("bot: shutting down")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	return server.Shutdown(shutdownCtx)
}
