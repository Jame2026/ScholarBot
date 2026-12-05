// Command ingest runs one lesson ingestion pass and exits.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"strconv"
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
	if year != "" {
		if _, err := strconv.Atoi(year); err != nil {
			return fmt.Errorf("ingest: -year must be a number, got %q", year)
		}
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

	if year == "" {
		year = strconv.Itoa(container.Clock.Now().Year())
	}
	if dir == "" {
		dir = container.Config.Ingest.SourcesPath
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

	container.Log.Info("ingest: run complete",
		slog.Int64("run_id", result.RunID),
		slog.String("status", result.Status),
		slog.Int("documents_seen", result.DocumentsSeen),
		slog.Int("created", result.Created),
		slog.Int("updated", result.Updated),
		slog.Int("unchanged", result.Unchanged),
		slog.Int("skipped", result.Skipped),
		slog.Int("errors", len(result.Errors)),
	)
	for _, message := range result.Errors {
		container.Log.Warn("ingest: document problem", slog.String("detail", message))
	}

	if result.Status == ingestion.StatusFailed {
		return fmt.Errorf("ingest: run %d failed (%d error(s)); see the log above", result.RunID, len(result.Errors))
	}
	return nil
}
