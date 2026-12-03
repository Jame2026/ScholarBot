// Package httpx renders the API envelope shared by every surface. Success
// responses are `{"data": ..., "meta": ...}` and failures are
// `{"error": {"code", "message", "details"}}`, so clients can branch on the
// stable code instead of parsing prose.
package httpx

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
)

// Envelope is the success response body.
type Envelope struct {
	Data any `json:"data"`
	Meta any `json:"meta,omitempty"`
}

// ErrorBody is the error payload.
type ErrorBody struct {
	Code    apperrors.Code  `json:"code"`
	Message string          `json:"message"`
	Details map[string]any  `json:"details,omitempty"`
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

// Fail renders err as the standard error envelope and aborts the chain.
// Internal errors are logged with their cause and masked for the client.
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

	body := ErrorBody{
		Code:    appErr.Code,
		Message: apperrors.PublicMessage(appErr),
		Details: appErr.Details,
	}
	c.AbortWithStatusJSON(status, ErrorEnvelope{Error: body})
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

// BindJSON decodes and validates the request body, writing a 422 envelope and
// returning false when the body is unusable.
func BindJSON(c *gin.Context, target any) (*apperrors.Error, bool) {
	if err := c.ShouldBindJSON(target); err != nil {
		return apperrors.Validation("malformed request body").WithCause(err), false
	}
	if validator, ok := target.(interface{ Validate() apperrors.Code }); ok {
		if code := validator.Validate(); code != "" {
			return apperrors.New(code, "request validation failed"), false
		}
	}
	if validator, ok := target.(interface {
		Validate() error
	}); ok {
		if err := validator.Validate(); err != nil {
			return apperrors.From(err), false
		}
	}
	return nil, true
}

// RequestID returns the request id stored by the middleware, or an empty
// string when the route is not behind it (tests).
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

// DecodeInto reads a JSON body without envelope semantics, used by webhook
// handlers that must inspect the raw payload for signature verification.
func DecodeInto(c *gin.Context, target any) error {
	if err := c.ShouldBindJSON(target); err != nil {
		return apperrors.Validation("malformed request body").WithCause(err)
	}
	return nil
}

// IsClientError reports whether the error maps to a 4xx status.
func IsClientError(err error) bool {
	appErr, ok := apperrors.As(err)
	if !ok {
		return false
	}
	status := appErr.HTTPStatus()
	return status >= 400 && status < 500
}

// ErrMissingUser is returned by handlers that require authentication when the
// middleware did not attach an actor.
var ErrMissingUser = errors.New("httpx: authenticated user missing from context")
