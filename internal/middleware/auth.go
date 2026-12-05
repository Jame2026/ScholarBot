package middleware

import (
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// Actor is the authenticated caller attached to the request context.
type Actor struct {
	UserID    int64
	PublicID  string
	Role      string
	SessionID string
	Via       string // "session" or "telegram"
}

// Role constants mirror the users.role check constraint.
const (
	RoleStudent = "student"
	RoleAdmin   = "admin"
	RoleSupport = "support"
)

// CanAdminister reports whether the role may use staff surfaces.
func (a Actor) CanAdminister() bool {
	return a.Role == RoleAdmin || a.Role == RoleSupport
}

// CanManagePayments reports whether the role may refund or manually activate.
// Support staff can view and triage; only admins move money.
func (a Actor) CanManagePayments() bool { return a.Role == RoleAdmin }

const actorContextKey = "auth_actor"

// ActorFrom reads the authenticated actor from the context.
func ActorFrom(c *gin.Context) (Actor, bool) {
	value, ok := c.Get(actorContextKey)
	if !ok {
		return Actor{}, false
	}
	actor, ok := value.(Actor)
	return actor, ok
}

// SetActor attaches an actor. Token routes use this after verifying Telegram
// initData or an API token.
func SetActor(c *gin.Context, actor Actor) {
	c.Set(actorContextKey, actor)
}

// TokenParser resolves a bearer token (Mini App / API clients) to an actor.
type TokenParser interface {
	ParseToken(token string) (Actor, error)
}

// SessionResolver resolves a cookie session (browser and admin) to an actor.
type SessionResolver interface {
	ResolveSession(rawToken string) (Actor, error)
}

// Gate authenticates requests. It is a struct rather than a bare function so the
// resolver pair is validated once at construction instead of on every request.
type Gate struct {
	tokens   TokenParser
	sessions SessionResolver
	log      *slog.Logger
}

// NewGate builds the authentication gate.
func NewGate(tokens TokenParser, sessions SessionResolver) *Gate {
	return &Gate{tokens: tokens, sessions: sessions, log: slog.Default()}
}

// Authenticate accepts either a bearer token or a session cookie. Mini App calls
// carry a short-lived bearer token held in memory; browsers and the admin
// dashboard carry an httpOnly cookie.
func (g *Gate) Authenticate() gin.HandlerFunc {
	return func(c *gin.Context) {
		if authorization := strings.TrimSpace(c.GetHeader("Authorization")); strings.HasPrefix(authorization, "Bearer ") {
			token := strings.TrimSpace(strings.TrimPrefix(authorization, "Bearer "))
			if token == "" {
				resources.Fail(c, g.log, apperrors.Unauthorized("missing bearer token"))
				return
			}
			actor, err := g.tokens.ParseToken(token)
			if err != nil {
				resources.Fail(c, g.log, err)
				return
			}
			actor.Via = "telegram"
			c.Set(actorContextKey, actor)
			c.Next()
			return
		}

		rawCookie, err := c.Cookie(SessionCookieName())
		if err != nil || rawCookie == "" {
			resources.Fail(c, g.log, apperrors.Unauthorized("authentication required"))
			return
		}
		actor, err := g.sessions.ResolveSession(rawCookie)
		if err != nil {
			resources.Fail(c, g.log, err)
			return
		}
		actor.Via = "session"
		c.Set(actorContextKey, actor)
		c.Next()
	}
}

// RequireAdmin guards staff surfaces: the actor must have a staff role.
func RequireAdmin() gin.HandlerFunc {
	return func(c *gin.Context) {
		actor, ok := ActorFrom(c)
		if !ok {
			resources.Fail(c, slog.Default(), apperrors.Unauthorized("authentication required"))
			return
		}
		if !actor.CanAdminister() {
			resources.Fail(c, slog.Default(), apperrors.Forbidden("staff role required").WithDetail("role", actor.Role))
			return
		}
		c.Next()
	}
}

// RequirePaymentAdmin guards refunds and manual activations.
func RequirePaymentAdmin() gin.HandlerFunc {
	return func(c *gin.Context) {
		actor, ok := ActorFrom(c)
		if !ok {
			resources.Fail(c, slog.Default(), apperrors.Unauthorized("authentication required"))
			return
		}
		if !actor.CanManagePayments() {
			resources.Fail(c, slog.Default(), apperrors.Forbidden("admin role required for payment changes").WithDetail("role", actor.Role))
			return
		}
		c.Next()
	}
}

// CSRF protects cookie-authenticated mutations with the double-submit pattern:
// the token from the non-httpOnly cookie must equal the header value. Bearer
// token requests are exempt because browsers never attach them automatically.
func CSRF(cookieName string) gin.HandlerFunc {
	return func(c *gin.Context) {
		switch c.Request.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
			c.Next()
			return
		}
		if strings.HasPrefix(c.GetHeader("Authorization"), "Bearer ") {
			c.Next()
			return
		}
		cookieToken, err := c.Cookie(cookieName)
		headerToken := c.GetHeader("X-CSRF-Token")
		if err != nil || cookieToken == "" || headerToken == "" || cookieToken != headerToken {
			resources.Fail(c, slog.Default(), apperrors.Forbidden("invalid csrf token").WithDetail("reason", "double_submit_mismatch"))
			return
		}
		c.Next()
	}
}

// RateLimit is the limiter contract the middleware depends on. The cache-backed
// implementation lives in platform/cache.
type RateLimit interface {
	Allow(key string, limit int, window time.Duration) (bool, error)
}

// RateLimitByIP throttles anonymous traffic per client address.
func RateLimitByIP(limiter RateLimit, limit int, window time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		allowed, err := limiter.Allow("ip:"+c.ClientIP(), limit, window)
		if err != nil {
			// Fail open: a limiter outage must not take the API down, but it is logged.
			slog.Default().WarnContext(c.Request.Context(), "rate limiter unavailable", slog.String("error", err.Error()))
			c.Next()
			return
		}
		if !allowed {
			c.Header("Retry-After", strconvItoa(int(window.Seconds())))
			resources.Fail(c, slog.Default(), apperrors.RateLimited("too many requests, please retry later"))
			return
		}
		c.Next()
	}
}

// RateLimitByUser throttles authenticated traffic per user.
func RateLimitByUser(limiter RateLimit, limit int, window time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		actor, ok := ActorFrom(c)
		if !ok {
			c.Next()
			return
		}
		allowed, err := limiter.Allow("user:"+actor.PublicID, limit, window)
		if err != nil {
			slog.Default().WarnContext(c.Request.Context(), "rate limiter unavailable", slog.String("error", err.Error()))
			c.Next()
			return
		}
		if !allowed {
			c.Header("Retry-After", strconvItoa(int(window.Seconds())))
			resources.Fail(c, slog.Default(), apperrors.RateLimited("too many requests, please retry later"))
			return
		}
		c.Next()
	}
}

// defaultSessionCookie is overridden at startup by SetSessionCookieName.
var defaultSessionCookie = "scholarbot_session"

// SetSessionCookieName configures the cookie the middleware reads.
func SetSessionCookieName(name string) {
	if name != "" {
		defaultSessionCookie = name
	}
}

// SessionCookieName returns the configured session cookie name.
func SessionCookieName() string { return defaultSessionCookie }

// ensure strconv stays referenced by the retry-after helper signature.
var _ = strconv.Itoa
