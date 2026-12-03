// Package idgen produces the public identifiers returned to clients. Internal
// bigint ids stay inside the database; API surfaces only ever expose ULIDs so
// that resources cannot be enumerated and sequences are not leaked.
package idgen

import (
	"crypto/rand"
	"io"
	"sync"
	"time"

	"github.com/oklog/ulid/v2"
)

// Generator produces new public identifiers.
type Generator interface {
	New() string
}

// New returns the production ULID generator. It reads entropy from crypto/rand
// and is safe for concurrent use.
func New() Generator {
	return &generator{entropy: ulid.Monotonic(rand.Reader, 0)}
}

// NewWith returns a generator reading entropy from r. Tests pass a fixed reader
// to obtain predictable identifiers.
func NewWith(r io.Reader) Generator {
	return &generator{entropy: ulid.Monotonic(r, 0)}
}

type generator struct {
	mu      sync.Mutex
	entropy io.Reader
}

// New returns a 26-character Crockford base32 ULID. Its timestamp prefix keeps
// identifiers roughly sortable by creation time.
func (g *generator) New() string {
	g.mu.Lock()
	defer g.mu.Unlock()
	return ulid.MustNew(ulid.Timestamp(time.Now()), g.entropy).String()
}

// Valid reports whether s is a syntactically valid ULID.
func Valid(s string) bool {
	_, err := ulid.ParseStrict(s)
	return err == nil
}

// Null is the zero value used when a public id is absent.
const Null = "00000000000000000000000000"
