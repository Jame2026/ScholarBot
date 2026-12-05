package notifications

import "errors"

// Sentinel errors for outbox conditions. Delivery is at-least-once, so these
// describe why a message stopped being retried.
var (
	// ErrBlockedRecipient reports a student who blocked the bot. Such a message is
	// never retried.
	ErrBlockedRecipient = errors.New("notifications: recipient blocked the bot")

	// ErrRetriesExhausted reports a message that hit the attempt cap.
	ErrRetriesExhausted = errors.New("notifications: retry budget exhausted")

	// ErrTemplateMissing reports an unknown template key, which is a programming
	// error rather than a delivery failure.
	ErrTemplateMissing = errors.New("notifications: unknown template key")
)
