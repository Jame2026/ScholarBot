// Command ingest runs one ingestion pass over the lesson source documents.
//
// It is the operator-facing entry point for the pipeline that the worker also
// serves as the ingestion.run job: it wires the same application container, runs
// a single pass and exits. Re-running it is safe and cheap, because ingestion
// compares content hashes and leaves unchanged lessons untouched.
//
// The source directory defaults to INGEST_SOURCES_PATH. Documents that cannot be
// read or mapped are reported and skipped, never guessed at; the exit status is
// non-zero only when the pass itself could not run.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Jame2026/ScholarBot/internal/app"
	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
)

func main() {
	grade := flag.String("grade", "", "grade code to attribute the lessons to, e.g. grade_12")
	subject := flag.String("subject", "", "subject code, e.g. chemistry")
	year := flag.String("year", "", "academic year, e.g. 2026 (defaults to the current year)")
	dir := flag.String("dir", "", "source directory (defaults to INGEST_SOURCES_PATH)")
	flag.Parse()

	if err := run(*grade, *subject, *year, *dir); err != nil {
		slog.Error("ingest: fatal", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run(grade, subject, year, dir string) error {
	if grade == "" || subject == "" {
		return errors.New("ingest: -grade and -subject are required")
	}
	if year == "" {
		year = fmt.Sprintf("%d", time.Now().Year())
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	container, err := app.New(ctx)
	if err != nil {
		return err
	}
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if closeErr := container.Close(shutdownCtx); closeErr != nil {
			container.Log.Error("ingest: shutdown cleanup failed", slog.String("error", closeErr.Error()))
		}
	}()

	if dir == "" {
		dir = container.Config.Raw.Ingest.SourcesPath
	}
	if dir == "" {
		return errors.New("ingest: no source directory: pass -dir or set INGEST_SOURCES_PATH")
	}

	result, err := container.Ingestion.Run(ctx, ingestion.RunInput{
		GradeCode:    grade,
		SubjectCode:  subject,
		AcademicYear: year,
		SourceDir:    dir,
	})
	if err != nil {
		return err
	}

	// The report is the operator's only view of a one-shot run, so it prints the
	// same counters the admin dashboard reads from ingestion_runs.
	report := map[string]any{
		"run_id":         result.RunID,
		"status":         result.Status,
		"documents_seen": result.DocumentsSeen,
		"created":        result.Created,
		"updated":        result.Updated,
		"unchanged":      result.Unchanged,
		"skipped":        result.Skipped,
		"errors":         result.Errors,
	}
	container.Log.Info("ingest: run complete", slog.Any("result", report))

	if result.Status == ingestion.StatusFailed {
		return fmt.Errorf("ingest: run %d failed: %v", result.RunID, result.Errors)
	}
	return nil
}
