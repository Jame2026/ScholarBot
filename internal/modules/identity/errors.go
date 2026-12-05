package identity

import "errors"

// Sentinel errors for identity failures that handlers and the bot need to branch
// on. Anything that carries a client-facing code goes through `apperrors`
// instead; these are the internal conditions that callers retry or route around.
var (
	// ErrNotLinked reports a Telegram update from an account that has no user yet.
	ErrNotLinked = errors.New("identity: telegram account is not linked")

	// ErrAccountBlocked reports an operator-blocked account attempting to
	// authenticate. The session layer converts it to a forbidden response.
	ErrAccountBlocked = errors.New("identity: account is blocked")

	// ErrSessionExpired reports a credential past its expiry.
	ErrSessionExpired = errors.New("identity: session expired")
)
