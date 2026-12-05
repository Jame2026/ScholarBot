// Package logger builds the JSON slog logger every process uses. Log records
// carry the environment and, when supplied by middleware, the request id so
// that one request can be traced across services.
package logger

import (
	"fmt"
	"io"
	"log/slog"
	"os"
	"strings"
)

// New builds a JSON logger for the given environment and level. Local
// development adds source locations; every other environment stays lean.
func New(env, level string) (*slog.Logger, error) {
	return NewWithWriter(os.Stdout, env, level)
}

// NewWithWriter is New with an explicit destination, which tests use to
// capture records.
func NewWithWriter(w io.Writer, env, level string) (*slog.Logger, error) {
	lvl, err := parseLevel(level)
	if err != nil {
		return nil, err
	}
	handler := slog.NewJSONHandler(w, &slog.HandlerOptions{
		Level:     lvl,
		AddSource: env == "local",
	})
	return slog.New(handler).With(slog.String("app_env", env)), nil
}

// Discard returns a logger that drops everything, for tests that only need a
// non-nil logger.
func Discard() *slog.Logger {
	return slog.New(slog.NewJSONHandler(io.Discard, nil))
}

// WithRequestID annotates a logger with the request id.
func WithRequestID(base *slog.Logger, requestID string) *slog.Logger {
	if base == nil {
		base = Discard()
	}
	if requestID == "" {
		return base
	}
	return base.With(slog.String("request_id", requestID))
}

// WithUser annotates a logger with the user public id. Business code must never
// log internal ids or personal data.
func WithUser(base *slog.Logger, publicID string) *slog.Logger {
	if base == nil {
		base = Discard()
	}
	if publicID == "" {
		return base
	}
	return base.With(slog.String("user_public_id", publicID))
}

func parseLevel(level string) (slog.Level, error) {
	switch strings.ToLower(strings.TrimSpace(level)) {
	case "", "info":
		return slog.LevelInfo, nil
	case "debug":
		return slog.LevelDebug, nil
	case "warn", "warning":
		return slog.LevelWarn, nil
	case "error":
		return slog.LevelError, nil
	default:
		return 0, fmt.Errorf("unsupported log level %q", level)
	}
}
