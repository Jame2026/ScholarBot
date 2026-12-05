// Command api serves the public REST API, the admin API and provider webhooks.
//
// It is one of five processes built from this repository (api, bot, worker,
// scheduler, migrate). Dependencies are wired in cmd/internal/wiring and the
// routes are assembled in internal/routes; this file only owns process lifecycle:
// start, serve, shut down gracefully.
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
		slog.Error("api: fatal", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run() error {
	// Signals are handled before startup so a Ctrl-C during boot is still graceful.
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
			container.Log.Error("api: shutdown cleanup failed", slog.String("error", closeErr.Error()))
		}
	}()

	cfg := container.Config
	server := &http.Server{
		Addr:              cfg.App.HTTP.Addr,
		Handler:           routes.NewAPIEngine(container.RouteDeps()),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       cfg.App.HTTP.ReadTimeout,
		WriteTimeout:      cfg.App.HTTP.WriteTimeout,
		IdleTimeout:       cfg.App.HTTP.IdleTimeout,
	}

	serverErr := make(chan error, 1)
	go func() {
		container.Log.Info("api: listening",
			slog.String("addr", cfg.App.HTTP.Addr),
			slog.String("env", cfg.App.Env),
		)
		if listenErr := server.ListenAndServe(); listenErr != nil && !errors.Is(listenErr, http.ErrServerClosed) {
			serverErr <- listenErr
		}
	}()

	select {
	case err := <-serverErr:
		return err
	case <-ctx.Done():
		container.Log.Info("api: shutting down")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	return server.Shutdown(shutdownCtx)
}
