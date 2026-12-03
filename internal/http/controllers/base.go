// Package controllers translates HTTP requests into service calls and shapes
// the response. Controllers contain no business logic and never touch the
// database, per CONVENTIONS.md §3.
package controllers

import (
	"context"
	"log/slog"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/http/httpx"
	"github.com/Jame2026/ScholarBot/internal/middleware"
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
)

// Dependencies are the services every client controller may use.
type Dependencies struct {
	Identity identity.Service
	Catalog  catalog.Service
	Billing  billing.Service
	Log      *slog.Logger
}

// Base holds the shared controller plumbing.
type Base struct {
	deps Dependencies
}

// NewBase builds the shared controller state.
func NewBase(deps Dependencies) Base {
	if deps.Log == nil {
		deps.Log = slog.Default()
	}
	return Base{deps: deps}
}

// actor resolves the authenticated actor or fails the request. Route guards
// already authenticate; this is the belt-and-braces check every handler keeps.
func (b Base) actor(c *gin.Context) (Actor, bool) {
	actor, ok := middleware.ActorFrom(c)
	if !ok {
		httpx.Fail(c, b.deps.Log, apperrors.Unauthorized("authentication required"))
		return Actor{}, false
	}
	return Actor{
		UserID:   actor.UserID,
		PublicID: actor.PublicID,
		Role:     actor.Role,
	}, true
}

// Actor is the controller view of the authenticated caller.
type Actor struct {
	UserID   int64
	PublicID string
	Role     string
}

// bind validates a request body, writing a 422 when invalid.
func bind[T any, PT interface {
	*T
	Validate() error
}](c *gin.Context) (PT, bool) {
	var body T
	if err := c.ShouldBindJSON(&body); err != nil {
		httpx.Fail(c, slog.Default(), apperrors.Validation("malformed request body").WithCause(err))
		return nil, false
	}
	ptr := PT(&body)
	if err := ptr.Validate(); err != nil {
		httpx.Fail(c, slog.Default(), err)
		return nil, false
	}
	return ptr, true
}

// withContext derives a context that is cancelled when the client disconnects.
func withContext(c *gin.Context) context.Context { return c.Request.Context() }
