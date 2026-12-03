package apperrors

import (
	"errors"
	"fmt"
	"net/http"
	"testing"
)

func TestHTTPStatusMapping(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		err  error
		want int
	}{
		{"not found", NotFound("lesson %s", "x"), http.StatusNotFound},
		{"validation", Validation("bad"), http.StatusUnprocessableEntity},
		{"conflict", Conflict("paid"), http.StatusConflict},
		{"unauthorized", Unauthorized("no token"), http.StatusUnauthorized},
		{"forbidden", Forbidden("role"), http.StatusForbidden},
		{"quota", QuotaExceeded("limit"), http.StatusTooManyRequests},
		{"rate limited", RateLimited("slow"), http.StatusTooManyRequests},
		{"upstream", Upstream("gateway"), http.StatusBadGateway},
		{"unavailable", Unavailable("db"), http.StatusServiceUnavailable},
		{"internal", Internal(errors.New("boom")), http.StatusInternalServerError},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			appErr, ok := As(tc.err)
			if !ok {
				t.Fatalf("expected *Error, got %T", tc.err)
			}
			if got := appErr.HTTPStatus(); got != tc.want {
				t.Fatalf("HTTPStatus() = %d, want %d", got, tc.want)
			}
		})
	}
}

func TestWrappingPreservesCode(t *testing.T) {
	t.Parallel()

	base := NotFound("lesson %s not found", "01H")
	wrapped := fmt.Errorf("load lesson: %w", base)

	if !Is(wrapped, CodeNotFound) {
		t.Fatalf("Is() = false, want true for wrapped not_found")
	}
	if got := CodeOf(wrapped); got != CodeNotFound {
		t.Fatalf("CodeOf() = %q, want %q", got, CodeNotFound)
	}
	if got := PublicMessage(wrapped); got != "lesson 01H not found" {
		t.Fatalf("PublicMessage() = %q", got)
	}
}

func TestFromDefaultsToInternal(t *testing.T) {
	t.Parallel()

	raw := errors.New("connection reset")
	appErr := From(raw)
	if appErr.Code != CodeInternal {
		t.Fatalf("code = %q, want %q", appErr.Code, CodeInternal)
	}
	if !errors.Is(appErr, raw) {
		t.Fatalf("From() should preserve the cause")
	}
	if got := PublicMessage(appErr); got != "internal error" {
		t.Fatalf("PublicMessage() leaked %q", got)
	}
}

func TestDetailsAreChainable(t *testing.T) {
	t.Parallel()

	err := QuotaExceeded("daily limit reached").WithDetail("key", "ai_questions_per_day").WithDetail("limit", 5)
	appErr, ok := As(err)
	if !ok {
		t.Fatal("expected *Error")
	}
	if appErr.Details["key"] != "ai_questions_per_day" {
		t.Fatalf("details = %#v", appErr.Details)
	}
	if appErr.Details["limit"] != 5 {
		t.Fatalf("details = %#v", appErr.Details)
	}
}
