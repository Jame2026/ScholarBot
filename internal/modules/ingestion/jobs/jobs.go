// Package jobs registers the ingestion module's background handlers.
package jobs

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// RunPayload is the ingestion-run job payload. It names the scope and the source
// directory, never the documents themselves.
type RunPayload struct {
	GradeCode    string `json:"grade_code"`
	SubjectCode  string `json:"subject_code"`
	AcademicYear string `json:"academic_year"`
	SourceDir    string `json:"source_dir"`
}

// RunHandler executes an ingestion pass.
type RunHandler struct {
	Ingestion ingestion.Service
	Logger    *slog.Logger
}

// Register binds the ingestion job to the queue.
func (h RunHandler) Register(q queue.Queue) error {
	if err := q.Register(queue.JobIngestionRun, h.HandleRun); err != nil {
		return fmt.Errorf("ingestion jobs: register run: %w", err)
	}
	return nil
}

// HandleRun ingests every supported document in the configured directory.
func (h RunHandler) HandleRun(ctx context.Context, job queue.Job) error {
	var payload RunPayload
	if err := job.Decode(&payload); err != nil {
		return err
	}
	result, err := h.Ingestion.Run(ctx, ingestion.RunInput{
		GradeCode:    payload.GradeCode,
		SubjectCode:  payload.SubjectCode,
		AcademicYear: payload.AcademicYear,
		SourceDir:    payload.SourceDir,
	})
	if err != nil {
		return err
	}
	if h.Logger != nil {
		h.Logger.InfoContext(ctx, "ingestion jobs: run finished",
			slog.Int64("run_id", result.RunID),
			slog.String("status", result.Status),
			slog.Int("created", result.Created),
			slog.Int("updated", result.Updated),
			slog.Int("skipped", result.Skipped),
		)
	}
	return nil
}
