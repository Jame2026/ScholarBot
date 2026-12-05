package catalog

import "errors"

// Sentinel errors for catalog conditions that callers branch on. Client-facing
// failures use `apperrors`; these describe content state.
var (
	// ErrNoSections reports an attempt to publish a lesson whose sections were
	// never ingested. Publishing an empty lesson would show students a blank page.
	ErrNoSections = errors.New("catalog: lesson has no sections")

	// ErrNotPublished reports a draft lesson requested on a student surface.
	ErrNotPublished = errors.New("catalog: lesson is not published")
)
