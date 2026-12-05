// Package clock supplies the current time through an interface. Business logic
// never calls time.Now directly: tests advance a fake clock to exercise
// subscription periods, expiries and token lifetimes deterministically.
package clock

import (
	"sync"
	"time"
)

// Clock reports the current time.
type Clock interface {
	Now() time.Time
}

type system struct{}

// System returns the real clock. All times are UTC so that stored periods and
// expiries are unambiguous; presentation converts to Asia/Phnom_Penh.
func System() Clock { return system{} }

// Now returns the current UTC time.
func (system) Now() time.Time { return time.Now().UTC() }

// Fake is a manually advanced clock for tests. It is safe for concurrent use.
type Fake struct {
	mu  sync.Mutex
	now time.Time
}

// NewFake returns a fake clock pinned to t (stored in UTC).
func NewFake(t time.Time) *Fake {
	return &Fake{now: t.UTC()}
}

// Now returns the fake clock's current time.
func (f *Fake) Now() time.Time {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.now
}

// Advance moves the clock forward by d.
func (f *Fake) Advance(d time.Duration) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.now = f.now.Add(d)
}

// Set replaces the fake clock's time.
func (f *Fake) Set(t time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.now = t.UTC()
}

// Fixed returns a clock that never advances, for pure unit tests.
func Fixed(t time.Time) Clock { return &Fake{now: t.UTC()} }
