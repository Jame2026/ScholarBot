package db

import (
	"errors"
	"fmt"

	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/postgres" // registers the postgres driver
	_ "github.com/golang-migrate/migrate/v4/source/file"       // registers the file source
)

// Direction selects whether migrations are applied or rolled back.
type Direction string

const (
	// Up applies all pending migrations.
	Up Direction = "up"
	// Down rolls back the most recent migration.
	Down Direction = "down"
	// UpOne applies a single migration.
	UpOne Direction = "up-one"
	// DownOne rolls back a single migration.
	DownOne Direction = "down-one"
)

// Migrate applies or rolls back SQL migrations in dir against dsn.
func Migrate(dsn, dir string, direction Direction) error {
	if dsn == "" {
		return errors.New("db: empty DSN")
	}
	m, err := migrate.New("file://"+dir, dsn)
	if err != nil {
		return fmt.Errorf("db: open migrations from %s: %w", dir, err)
	}
	defer func() {
		// Close returns both source and database errors; migration state is what
		// matters at this point, so the error is deliberately ignored.
		_, _ = m.Close()
	}()

	switch direction {
	case Up:
		err = m.Up()
	case Down:
		err = m.Down()
	case UpOne:
		err = m.Steps(1)
	case DownOne:
		err = m.Steps(-1)
	default:
		return fmt.Errorf("db: unknown migration direction %q", direction)
	}
	if err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return fmt.Errorf("db: migrate %s: %w", direction, err)
	}
	return nil
}
