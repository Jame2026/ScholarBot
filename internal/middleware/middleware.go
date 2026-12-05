// Package middleware holds the cross-cutting HTTP concerns: request ids,
// structured access logs, panic recovery, CORS, authentication, rate limiting,
// webhook signature verification, CSRF and security headers. Routes wire these
// explicitly so each surface can choose the right combination.
package middleware

import (
	"log/slog"
	"net/http"
	"runtime/debug"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// RequestID assigns an id to every request, echoes it back to the client and
// stores it in the context so logs can be correlated.
func RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		id := strings.TrimSpace(c.GetHeader(resources.HeaderRequestID))
		if id == "" || len(id) > 128 {
			id = uuid.NewString()
		}
		c.Set(resources.ContextRequestID, id)
		c.Header(resources.HeaderRequestID, id)
		c.Next()
	}
}

// AccessLog writes one structured record per request. Student message text and
// tokens are never logged; only route, status and timing.
func AccessLog(log *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		attrs := []any{
			slog.String("request_id", resources.RequestID(c)),
			slog.String("method", c.Request.Method),
			slog.String("route", c.FullPath()),
			slog.String("path", c.Request.URL.Path),
			slog.Int("status", c.Writer.Status()),
			slog.Duration("latency", time.Since(start)),
			slog.String("ip", c.ClientIP()),
		}
		if actor, ok := ActorFrom(c); ok {
			attrs = append(attrs, slog.String("user_public_id", actor.PublicID))
		}
		switch {
		case c.Writer.Status() >= http.StatusInternalServerError:
			log.ErrorContext(c.Request.Context(), "request", attrs...)
		case c.Writer.Status() >= http.StatusBadRequest:
			log.WarnContext(c.Request.Context(), "request", attrs...)
		default:
			log.InfoContext(c.Request.Context(), "request", attrs...)
		}
	}
}

// Recovery converts a panic into a 500 error envelope and logs the stack. It is
// the only place a panic is tolerated outside startup.
func Recovery(log *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if recovered := recover(); recovered != nil {
				log.ErrorContext(c.Request.Context(), "panic recovered",
					slog.Any("panic", recovered),
					slog.String("request_id", resources.RequestID(c)),
					slog.String("route", c.FullPath()),
					slog.String("stack", string(debug.Stack())),
				)
				c.AbortWithStatusJSON(http.StatusInternalServerError, resources.ErrorEnvelope{Error: resources.ErrorBody{
					Code:    apperrors.CodeInternal,
					Message: "internal error",
				}})
			}
		}()
		c.Next()
	}
}

// CORS applies the strict origin allowlist configured per environment.
func CORS(allowedOrigins []string) gin.HandlerFunc {
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if origin != "" && slices.Contains(allowedOrigins, origin) {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Vary", "Origin")
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS")
			c.Header("Access-Control-Allow-Headers", "Content-Type,Authorization,Idempotency-Key,X-Request-ID,X-CSRF-Token")
			c.Header("Access-Control-Max-Age", "600")
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

// SecurityHeaders sets conservative defaults for HTML and API responses.
func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Referrer-Policy", "strict-origin-when-cross-origin")
		c.Header("X-Frame-Options", "DENY")
		c.Next()
	}
}

// strconvItoa renders a small non-negative integer for a header value.
func strconvItoa(v int) string {
	if v < 0 {
		v = 0
	}
	return strconv.Itoa(v)
}
