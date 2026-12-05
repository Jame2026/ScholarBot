package middleware

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/hashing"
)

// WebhookSignature verifies a provider webhook signature over the raw body
// before any handler runs, and makes the body available again for the handler.
// The verification scheme is HMAC-SHA256 hex in a configurable header, which
// every supported gateway adapter maps onto its own header name.
//
// Unverified webhooks are persisted by the handler for audit but never acted
// upon; rejecting them here keeps that decision out of every handler.
func WebhookSignature(secret, headerName string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if secret == "" {
			resources.Fail(c, slog.Default(), apperrors.Unavailable("webhook secret is not configured"))
			return
		}

		body, err := io.ReadAll(io.LimitReader(c.Request.Body, 1<<20))
		if err != nil {
			resources.Fail(c, slog.Default(), apperrors.Validation("unreadable webhook body").WithCause(err))
			return
		}
		// Restore the body for the handler that needs the raw payload.
		c.Request.Body = io.NopCloser(bytes.NewReader(body))

		signature := strings.TrimSpace(c.GetHeader(headerName))
		signature = strings.TrimPrefix(signature, "sha256=")

		provided, err := hex.DecodeString(signature)
		if err != nil || len(provided) == 0 {
			resources.Fail(c, slog.Default(), apperrors.Unauthorized("invalid webhook signature"))
			return
		}

		mac := hmac.New(sha256.New, []byte(secret))
		mac.Write(body)
		expected := mac.Sum(nil)

		if !hmac.Equal(provided, expected) {
			slog.Default().WarnContext(c.Request.Context(), "webhook signature mismatch",
				slog.String("request_id", resources.RequestID(c)),
				slog.String("header", headerName),
			)
			resources.Fail(c, slog.Default(), apperrors.Unauthorized("invalid webhook signature"))
			return
		}
		c.Next()
	}
}

// TelegramSecretToken verifies the secret token Telegram sends in
// X-Telegram-Bot-Api-Secret-Token for webhook mode.
func TelegramSecretToken(secret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if secret == "" {
			resources.Fail(c, slog.Default(), apperrors.Unavailable("telegram webhook secret is not configured"))
			return
		}
		provided := c.GetHeader("X-Telegram-Bot-Api-Secret-Token")
		if !hashing.ConstantTimeEqual(provided, secret) {
			resources.Fail(c, slog.Default(), apperrors.Unauthorized("invalid telegram secret token"))
			return
		}
		c.Next()
	}
}

// RequireIdempotencyKey rejects retryable mutations (order creation, refunds)
// that arrive without an Idempotency-Key header.
func RequireIdempotencyKey() gin.HandlerFunc {
	return func(c *gin.Context) {
		if strings.TrimSpace(c.GetHeader("Idempotency-Key")) == "" {
			resources.Fail(c, slog.Default(), apperrors.Validation("Idempotency-Key header is required"))
			return
		}
		c.Next()
	}
}

// AdminOnlyMethods is a helper for route groups that expose GET to support
// staff but restrict writes to admins.
func AdminOnlyMethods() gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.Method == http.MethodGet || c.Request.Method == http.MethodHead {
			c.Next()
			return
		}
		RequirePaymentAdmin()(c)
	}
}
