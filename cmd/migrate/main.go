// Command migrate applies or rolls back SQL migrations.
//
// Migrations run as a separate pre-deploy step, never from the api process, so a
// failed migration cannot leave a half-upgraded API serving traffic.
package main

import (
	"flag"
	"fmt"
	"log/slog"
	"os"

	"github.com/Jame2026/ScholarBot/internal/platform/config"
	"github.com/Jame2026/ScholarBot/internal/platform/db"
)

func main() {
	direction := flag.String("direction", "up", "migration direction: up|down|up-one|down-one")
	dir := flag.String("dir", "database/migrations", "directory holding the migration files")
	flag.Parse()

	if err := run(*direction, *dir); err != nil {
		slog.Error("migrate: fatal", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run(direction, dir string) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	migrationDirection := db.Direction(direction)
	switch migrationDirection {
	case db.Up, db.Down, db.UpOne, db.DownOne:
	default:
		return fmt.Errorf("migrate: unsupported direction %q", direction)
	}

	slog.Info("migrate: applying", slog.String("direction", direction), slog.String("dir", dir))
	if err := db.Migrate(cfg.DB.DSN(), dir, migrationDirection); err != nil {
		return err
	}
	slog.Info("migrate: done", slog.String("direction", direction))
	return nil
}
