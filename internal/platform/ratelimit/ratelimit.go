// Package ratelimit implements the cache-backed limiter used by middleware.
// Counters live in Redis in staging and production so limits are shared across
// instances; local development and tests use the in-memory cache.
package ratelimit

import (
	"context"
	"fmt"
	"time"

	"github.com/Jame2026/ScholarBot/internal/platform/cache"
)

// Limiter is a fixed-window counter backed by the cache.
type Limiter struct {
	cache cache.Cache
}

// New builds a limiter over the given cache.
func New(c cache.Cache) *Limiter {
	return &Limiter{cache: c}
}

// Allow increments the counter for key and reports whether the request is still
// within limit for the current window.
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
