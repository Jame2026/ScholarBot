// Command bot receives Telegram webhook updates.
//
// It acknowledges every update quickly (well under a second) and offloads slow
// work to the queue. In local development it can run the same handler in-process
// so a developer can test flows without a public HTTPS endpoint.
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

	"github.com/Jame2026/ScholarBot/internal/app"
	"github.com/Jame2026/ScholarBot/internal/http/controllers"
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

	container, err := app.New(ctx)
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

	cfg := container.Config.Raw
	if !cfg.Telegram.Enabled() {
		return errors.New("bot: TELEGRAM_BOT_TOKEN is required to run the bot process")
	}

	handler := controllers.NewWebhookController(container.Payments, container.Telegram, container.Log)

	router := routes.Build(routes.Deps{
		Log:      container.Log,
		Health:   handler,
		Webhooks: handler,
		Tokens:   container.SessionStore,
		Sessions: container.SessionStore,
		Limiter:  container.Limiter,

		// The bot process serves only health and webhooks: it must never expose the
		// API surface it does not own.
		WebhooksOnly:      true,
		TelegramSecret:    cfg.Telegram.WebhookSecret,
		WebhookRateLimit:  cfg.Telegram.WebhookRateLimit(),
		WebhookRateWindow: time.Minute,
	})

	// Register the webhook with Telegram once per environment. A failure here is
	// logged but not fatal: the receiver can still serve while an operator fixes
	// the URL or token.
	if cfg.Telegram.WebhookURL != "" {
		if setter, ok := container.TelegramBot.(interface {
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
		Handler:           router,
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
