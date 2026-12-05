package cache

import (
	"context"
	"fmt"
	"time"
)

// Limiter is the fixed-window rate limiter used by the HTTP middleware.
//
// It lives in the cache package because it is nothing but a counter in the
// shared cache: putting it in its own platform subpackage would add a layer
// without adding behaviour, and `ARCHITECTURE.md` §5 enumerates the platform
// packages explicitly.
type Limiter struct {
	cache Cache
}

// NewLimiter builds a limiter over the given cache.
func NewLimiter(c Cache) *Limiter {
	return &Limiter{cache: c}
}

// Allow increments the counter for key and reports whether the request is still
// within limit for the current window. A nil limiter allows everything, which is
// what a process that does not rate limit wants.
func (l *Limiter) Allow(key string, limit int, window time.Duration) (bool, error) {
	if l == nil || l.cache == nil {
		return true, nil
	}
	if limit <= 0 || window <= 0 {
		return true, nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	windowKey := fmt.Sprintf("rl:%s:%d", key, time.Now().UnixNano()/int64(window))
	count, err := l.cache.Increment(ctx, windowKey, window)
	if err != nil {
		return false, err
	}
	return count <= int64(limit), nil
}
