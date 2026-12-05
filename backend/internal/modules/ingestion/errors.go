package ingestion

import "errors"

// Sentinel errors for ingestion conditions. An unreadable or ambiguous document
// is skipped with a reason rather than guessed at (CONVENTIONS.md §11), so the
// service needs a way to distinguish "skipped" from "the run failed".
var (
	// ErrUnsupportedDocument reports a file no registered parser handles.
	ErrUnsupportedDocument = errors.New("ingestion: unsupported document type")

	// ErrNoLessons reports a parsed document that produced no lessons, which is
	// treated as a skip with a reason rather than a crash.
	ErrNoLessons = errors.New("ingestion: document has no lessons")
)
