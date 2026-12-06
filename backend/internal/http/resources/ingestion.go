package resources

import (
	"strconv"

	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
)

// IngestionRunResource is the staff view of one ingestion run.
type IngestionRunResource struct {
	ID            string  `json:"id"`
	Status        string  `json:"status"`
	DocumentsSeen int     `json:"documents_seen"`
	Created       int     `json:"created"`
	Updated       int     `json:"updated"`
	Unchanged     int     `json:"unchanged"`
	Skipped       int     `json:"skipped"`
	ErrorSummary  *string `json:"error_summary"`
	StartedAt     string  `json:"started_at"`
	FinishedAt    *string `json:"finished_at"`
	DurationMS    *int64  `json:"duration_ms"`
}

// IngestionRunItemResource is one document's outcome within a run.
type IngestionRunItemResource struct {
	ID               string  `json:"id"`
	SourceDocumentID *string `json:"source_document_id"`
	Status           string  `json:"status"`
	Message          *string `json:"message"`
	CreatedAt        string  `json:"created_at"`
}

// IngestionRunDetailResource is a run with its items.
type IngestionRunDetailResource struct {
	Run   IngestionRunResource       `json:"run"`
	Items []IngestionRunItemResource `json:"items"`
}

// ToIngestionRunResource shapes a run for the API.
func ToIngestionRunResource(run ingestion.Run) IngestionRunResource {
	res := IngestionRunResource{
		ID:            strconv.FormatInt(run.ID, 10),
		Status:        run.Status,
		DocumentsSeen: run.DocumentsSeen,
		Created:       run.Created,
		Updated:       run.Updated,
		Unchanged:     run.Unchanged,
		Skipped:       run.Skipped,
		ErrorSummary:  run.ErrorSummary,
		StartedAt:     formatTime(run.StartedAt),
		FinishedAt:    formatTimePtr(run.FinishedAt),
	}
	if run.FinishedAt != nil {
		ms := run.FinishedAt.Sub(run.StartedAt).Milliseconds()
		res.DurationMS = &ms
	}
	return res
}

// ToIngestionRunResources shapes a page of runs.
func ToIngestionRunResources(runs []ingestion.Run) []IngestionRunResource {
	out := make([]IngestionRunResource, 0, len(runs))
	for i := range runs {
		out = append(out, ToIngestionRunResource(runs[i]))
	}
	return out
}

// ToIngestionRunItemResources shapes a run's items.
func ToIngestionRunItemResources(items []ingestion.RunItem) []IngestionRunItemResource {
	out := make([]IngestionRunItemResource, 0, len(items))
	for i := range items {
		item := items[i]
		var doc *string
		if item.SourceDocumentID != nil {
			s := strconv.FormatInt(*item.SourceDocumentID, 10)
			doc = &s
		}
		out = append(out, IngestionRunItemResource{
			ID:               strconv.FormatInt(item.ID, 10),
			SourceDocumentID: doc,
			Status:           item.Status,
			Message:          item.Message,
			CreatedAt:        formatTime(item.CreatedAt),
		})
	}
	return out
}
