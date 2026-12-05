package payments

import "errors"

// ErrUnknownProvider is returned when a provider is not configured. It is a value
// rather than a formatted error so callers can test it with `errors.Is`.
type ErrUnknownProvider struct {
	Provider string
}

// Error implements the error interface.
func (e ErrUnknownProvider) Error() string {
	return "payments: provider " + e.Provider + " is not configured"
}

// Is reports whether target is also an ErrUnknownProvider, so `errors.Is` works
// across wrapped errors without exposing the struct type.
func (e ErrUnknownProvider) Is(target error) bool {
	_, ok := target.(ErrUnknownProvider)
	return ok
}

// Sentinel errors for payment conditions that callers branch on.
var (
	// ErrAmountMismatch reports a gateway event whose amount or currency does not
	// match the order. Activation must never proceed in that case.
	ErrAmountMismatch = errors.New("payments: webhook amount does not match the order")

	// ErrDuplicateProviderRef reports a provider reference already recorded, which
	// means the event was processed before.
	ErrDuplicateProviderRef = errors.New("payments: provider reference already recorded")
)
