package admin

import "errors"

// Sentinel errors for back-office conditions. Sensitive actions are guarded by a
// reason and an audit row, so these describe the cases where that contract is
// violated.
var (
	// ErrReasonRequired reports a sensitive action submitted without a usable
	// justification.
	ErrReasonRequired = errors.New("admin: a reason is required for this action")

	// ErrAuditWriteFailed reports an action that succeeded but whose audit row
	// could not be written. The caller must log loudly: the action already
	// happened and cannot be silently dropped from the trail.
	ErrAuditWriteFailed = errors.New("admin: audit log write failed")

	// ErrUnsupportedRole reports a role change to an unknown role.
	ErrUnsupportedRole = errors.New("admin: unsupported role")
)
