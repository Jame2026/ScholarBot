package requests

import (
	"strings"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// The admin payloads live here for the same reason as the client ones: the route
// handler only parses and forwards, and every sensitive action validates its
// justification in one place.
//
// Validation of *authorization* (role, payment permission) is the middleware's
// job; validation of the *payload* is this file's job.

// MinReasonLength is the shortest acceptable justification for a sensitive
// action. A one-character reason makes the audit log useless.
const MinReasonLength = 5

// RefundRequest is the staff refund payload.
type RefundRequest struct {
	AmountMinor int64  `json:"amount_minor"`
	Reason      string `json:"reason"`
}

// Validate checks the refund amount and justification.
func (r *RefundRequest) Validate() error {
	problems := ValidationError{}
	if r.AmountMinor <= 0 {
		problems["amount_minor"] = "must be positive"
	}
	if len(strings.TrimSpace(r.Reason)) < MinReasonLength {
		problems["reason"] = "must be at least 5 characters"
	}
	return problems.Validate()
}

// SubscriptionActionRequest is a manual activation or staff cancellation payload.
type SubscriptionActionRequest struct {
	Reason string `json:"reason"`
}

// Validate checks the justification.
func (r *SubscriptionActionRequest) Validate() error {
	problems := ValidationError{}
	if len(strings.TrimSpace(r.Reason)) < MinReasonLength {
		problems["reason"] = "must be at least 5 characters"
	}
	return problems.Validate()
}

// LessonReviewRequest is the content review payload.
type LessonReviewRequest struct {
	Publish bool   `json:"publish"`
	Reason  string `json:"reason"`
}

// Validate checks the justification.
func (r *LessonReviewRequest) Validate() error {
	problems := ValidationError{}
	if len(strings.TrimSpace(r.Reason)) < MinReasonLength {
		problems["reason"] = "must be at least 5 characters"
	}
	return problems.Validate()
}

// UserRoleRequest changes a staff role.
type UserRoleRequest struct {
	Role   string `json:"role"`
	Reason string `json:"reason"`
}

// Validate checks the role and justification.
func (r *UserRoleRequest) Validate() error {
	problems := ValidationError{}
	switch r.Role {
	case "student", "admin", "support":
	default:
		problems["role"] = "must be student, admin or support"
	}
	if len(strings.TrimSpace(r.Reason)) < MinReasonLength {
		problems["reason"] = "must be at least 5 characters"
	}
	return problems.Validate()
}

// UserStatusRequest blocks or unblocks an account.
type UserStatusRequest struct {
	Status string `json:"status"`
	Reason string `json:"reason"`
}

// Validate checks the status and justification.
func (r *UserStatusRequest) Validate() error {
	problems := ValidationError{}
	switch r.Status {
	case "active", "blocked":
	default:
		problems["status"] = "must be active or blocked"
	}
	if len(strings.TrimSpace(r.Reason)) < MinReasonLength {
		problems["reason"] = "must be at least 5 characters"
	}
	return problems.Validate()
}

// ValidateReason is a helper for actions that only need a justification.
func ValidateReason(reason string) error {
	if len(strings.TrimSpace(reason)) < MinReasonLength {
		return apperrors.Validation("a reason of at least 5 characters is required for this action").
			WithDetail("reason", "required")
	}
	return nil
}
