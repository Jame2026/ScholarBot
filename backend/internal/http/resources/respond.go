// Package resources owns the outbound representation of every API response:
// the JSON envelope, pagination parameters and the response shapes. Controllers
// call into this package and never build a response body themselves, so a field
// rename stays in one place.
//
// This replaces the older `http/httpx` helper package; `ARCHITECTURE.md` §5
// enumerates `http/{controllers,requests,resources}` and an envelope *is* the
// response representation.
package resources

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// timestampLayout is the RFC 3339 layout used for every timestamp we emit. Times
// are stored and serialized in UTC; the client renders Asia/Phnom_Penh.
const timestampLayout = "2006-01-02T15:04:05Z07:00"

// Envelope is the success response body.
type Envelope struct {
	Data any `json:"data"`
	Meta any `json:"meta,omitempty"`
}

// ErrorBody is the error payload.
type ErrorBody struct {
	Code    apperrors.Code `json:"code"`
	Message string         `json:"message"`
	Details map[string]any `json:"details,omitempty"`
}

// ErrorEnvelope is the failure response body.
type ErrorEnvelope struct {
	Error ErrorBody `json:"error"`
}

// OK writes a 200 response with data.
func OK(c *gin.Context, data any) {
	c.JSON(http.StatusOK, Envelope{Data: data})
}

// OKMeta writes a 200 response with data and meta (pagination).
func OKMeta(c *gin.Context, data, meta any) {
	c.JSON(http.StatusOK, Envelope{Data: data, Meta: meta})
}

// Created writes a 201 response with data.
func Created(c *gin.Context, data any) {
	c.JSON(http.StatusCreated, Envelope{Data: data})
}

// NoContent writes a 204 response.
func NoContent(c *gin.Context) {
	c.Status(http.StatusNoContent)
}

// Fail renders err as the standard error envelope and aborts the chain. Internal
// errors are logged with their cause and masked for the client.
func Fail(c *gin.Context, log *slog.Logger, err error) {
	if err == nil {
		return
	}
	appErr := apperrors.From(err)
	status := appErr.HTTPStatus()

	if status >= http.StatusInternalServerError && log != nil {
		log.ErrorContext(c.Request.Context(), "request failed",
			slog.String("error", err.Error()),
			slog.String("code", string(appErr.Code)),
			slog.String("request_id", RequestID(c)),
			slog.String("path", c.FullPath()),
		)
	}

	c.AbortWithStatusJSON(status, ErrorEnvelope{Error: ErrorBody{
		Code:    appErr.Code,
		Message: apperrors.PublicMessage(appErr),
		Details: appErr.Details,
	}})
}

// FailValidation reports a field-level validation problem with details.
func FailValidation(c *gin.Context, fields map[string]string) {
	details := make(map[string]any, len(fields))
	for field, message := range fields {
		details[field] = message
	}
	appErr := apperrors.Validation("request validation failed").WithDetails(details)
	c.AbortWithStatusJSON(appErr.HTTPStatus(), ErrorEnvelope{Error: ErrorBody{
		Code:    appErr.Code,
		Message: appErr.Message,
		Details: appErr.Details,
	}})
}

// RequestID returns the request id stored by the middleware, or the inbound
// header when the route is not behind it (tests).
func RequestID(c *gin.Context) string {
	if value, ok := c.Get(ContextRequestID); ok {
		if id, ok := value.(string); ok {
			return id
		}
	}
	return c.GetHeader(HeaderRequestID)
}

// ContextRequestID is the gin context key holding the request id.
const ContextRequestID = "request_id"

// HeaderRequestID is the inbound/outbound request id header.
const HeaderRequestID = "X-Request-ID"

// formatTimePtr renders an optional timestamp, returning nil when absent so the
// JSON field is omitted rather than sent as a zero date.
func formatTimePtr(t *time.Time) *string {
	if t == nil {
		return nil
	}
	formatted := t.UTC().Format(timestampLayout)
	return &formatted
}

// formatTime renders a required timestamp.
func formatTime(t time.Time) string { return t.UTC().Format(timestampLayout) }
