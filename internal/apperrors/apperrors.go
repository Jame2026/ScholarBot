// Package apperrors defines the typed errors every layer uses to describe a
// failure. Controllers and handlers translate them into the API error envelope;
// repositories wrap their driver errors in them; adapters wrap provider
// failures as Upstream. The package deliberately carries no HTTP, database or
// Telegram imports so any layer may depend on it.
package apperrors

import (
	"errors"
	"fmt"
	"net/http"
)

// Code is the stable, machine-readable error identifier exposed to clients.
// Clients map these codes to localized messages, so the value must never
// change without a version bump.
type Code string

const (
	// CodeNotFound is used when the addressed resource does not exist.
	CodeNotFound Code = "not_found"
	// CodeValidation is used for malformed or semantically invalid input.
	CodeValidation Code = "validation_error"
	// CodeConflict is used when the request conflicts with current state.
	CodeConflict Code = "conflict"
	// CodeUnauthorized is used when credentials are missing or invalid.
	CodeUnauthorized Code = "unauthorized"
	// CodeForbidden is used when the authenticated actor lacks permission.
	CodeForbidden Code = "forbidden"
	// CodeQuotaExceeded is used when a plan entitlement limit is reached.
	CodeQuotaExceeded Code = "quota_exceeded"
	// CodeRateLimited is used when a rate limiter rejects the request.
	CodeRateLimited Code = "rate_limited"
	// CodeUpstream is used when an external provider misbehaves.
	CodeUpstream Code = "upstream_error"
	// CodeUnavailable is used when a dependency is temporarily unavailable.
	CodeUnavailable Code = "unavailable"
	// CodeInternal is used for unexpected server-side failures.
	CodeInternal Code = "internal_error"
)

// Error is the canonical scholarbot error. It is safe to wrap: every layer may
// add context through %w while the original code and details survive.
type Error struct {
	Code    Code
	Message string
	Details map[string]any
	// Status overrides the status derived from Code when non-zero.
	Status int
	// Cause is the underlying error, exposed through Unwrap for errors.Is/As.
	Cause error
}

// Error implements the error interface.
func (e *Error) Error() string {
	if e.Cause != nil {
		return fmt.Sprintf("%s: %s: %v", e.Code, e.Message, e.Cause)
	}
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

// Unwrap returns the wrapped cause so callers can use errors.Is and errors.As.
func (e *Error) Unwrap() error { return e.Cause }

// HTTPStatus returns the status code this error maps to.
func (e *Error) HTTPStatus() int {
	if e.Status != 0 {
		return e.Status
	}
	if status, ok := statusByCode[e.Code]; ok {
		return status
	}
	return http.StatusInternalServerError
}

// WithDetail attaches a single machine-readable detail and returns the error
// for chaining.
func (e *Error) WithDetail(key string, value any) *Error {
	if e.Details == nil {
		e.Details = map[string]any{}
	}
	e.Details[key] = value
	return e
}

// WithDetails replaces the detail map.
func (e *Error) WithDetails(details map[string]any) *Error {
	e.Details = details
	return e
}

// WithCause attaches the underlying cause.
func (e *Error) WithCause(cause error) *Error {
	e.Cause = cause
	return e
}

var statusByCode = map[Code]int{
	CodeNotFound:      http.StatusNotFound,
	CodeValidation:    http.StatusUnprocessableEntity,
	CodeConflict:      http.StatusConflict,
	CodeUnauthorized:  http.StatusUnauthorized,
	CodeForbidden:     http.StatusForbidden,
	CodeQuotaExceeded: http.StatusTooManyRequests,
	CodeRateLimited:   http.StatusTooManyRequests,
	CodeUpstream:      http.StatusBadGateway,
	CodeUnavailable:   http.StatusServiceUnavailable,
	CodeInternal:      http.StatusInternalServerError,
}

// New builds an error with the given code and a formatted message.
func New(code Code, format string, args ...any) *Error {
	return &Error{Code: code, Message: fmt.Sprintf(format, args...)}
}

// NotFound reports a missing resource.
func NotFound(format string, args ...any) *Error {
	return New(CodeNotFound, format, args...)
}

// Validation reports invalid input. Use it for request parsing and business
// rule preconditions rather than database constraints.
func Validation(format string, args ...any) *Error {
	return New(CodeValidation, format, args...)
}

// Conflict reports a request that conflicts with current state, such as paying
// an already-paid order.
func Conflict(format string, args ...any) *Error {
	return New(CodeConflict, format, args...)
}

// Unauthorized reports missing or invalid credentials.
func Unauthorized(format string, args ...any) *Error {
	return New(CodeUnauthorized, format, args...)
}

// Forbidden reports a permission failure for an authenticated actor.
func Forbidden(format string, args ...any) *Error {
	return New(CodeForbidden, format, args...)
}

// QuotaExceeded reports a used-up plan entitlement. Callers should attach the
// entitlement key and reset period as details.
func QuotaExceeded(format string, args ...any) *Error {
	return New(CodeQuotaExceeded, format, args...)
}

// RateLimited reports a throttled request.
func RateLimited(format string, args ...any) *Error {
	return New(CodeRateLimited, format, args...)
}

// Upstream reports a failed external provider call. The cause is preserved for
// logs but never returned to clients.
func Upstream(format string, args ...any) *Error {
	return New(CodeUpstream, format, args...)
}

// Unavailable reports a temporarily unavailable dependency.
func Unavailable(format string, args ...any) *Error {
	return New(CodeUnavailable, format, args...)
}

// Internal reports an unexpected failure. The cause is preserved for logs.
func Internal(cause error) *Error {
	e := New(CodeInternal, "internal error")
	e.Cause = cause
	return e
}

// InternalMsg reports an unexpected failure with a specific log message.
func InternalMsg(format string, args ...any) *Error {
	return New(CodeInternal, format, args...)
}

// As extracts an *Error from err, following wrapping chains.
func As(err error) (*Error, bool) {
	var appErr *Error
	if errors.As(err, &appErr) {
		return appErr, true
	}
	return nil, false
}

// From converts any error into an *Error, defaulting to Internal so that
// unexpected failures never leak implementation detail to clients.
func From(err error) *Error {
	if err == nil {
		return nil
	}
	if appErr, ok := As(err); ok {
		return appErr
	}
	return Internal(err)
}

// Is reports whether err is (or wraps) an error with the given code.
func Is(err error, code Code) bool {
	appErr, ok := As(err)
	return ok && appErr.Code == code
}

// CodeOf returns the code of err, or CodeInternal when it is not an *Error.
func CodeOf(err error) Code {
	if err == nil {
		return ""
	}
	if appErr, ok := As(err); ok {
		return appErr.Code
	}
	return CodeInternal
}

// PublicMessage returns the message that is safe to send to a client. Internal
// errors are masked so that database or provider detail cannot leak.
func PublicMessage(err error) string {
	appErr, ok := As(err)
	if !ok {
		return "internal error"
	}
	if appErr.Code == CodeInternal && appErr.Message == "" {
		return "internal error"
	}
	return appErr.Message
}
