package ai

import "errors"

// Sentinel errors for tutor conditions. The client sees a localized message
// derived from the `apperrors` code; these let the service distinguish causes.
var (
	// ErrProviderUnavailable reports an upstream model failure that should fall
	// back to another provider or surface a friendly retry message.
	ErrProviderUnavailable = errors.New("ai: model provider unavailable")

	// ErrEmptyQuestion reports a blank or whitespace-only question.
	ErrEmptyQuestion = errors.New("ai: question is empty")

	// ErrEmbeddingDisabled reports chunking requested while no embedder is
	// configured, which is the normal state when LLM_ENABLED is false.
	ErrEmbeddingDisabled = errors.New("ai: embedding is not configured")
)
