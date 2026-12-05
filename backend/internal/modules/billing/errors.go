package billing

import "errors"

// Sentinel errors for billing conditions. Client-facing failures use
// `apperrors`; these are the internal states callers test with `errors.Is`.
var (
	// ErrNoSubscription reports that a user has nothing live, which is the normal
	// free-tier case rather than an error worth surfacing.
	ErrNoSubscription = errors.New("billing: no live subscription")

	// ErrTerminalSubscription reports a subscription in a state that cannot be
	// resurrected by a late payment (expired or canceled).
	ErrTerminalSubscription = errors.New("billing: subscription has ended")
)
