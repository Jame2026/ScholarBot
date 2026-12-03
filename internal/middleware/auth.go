package middleware

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/http/httpx"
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

// Authenticate accepts either a bearer token or a session cookie. Mini App
// calls carry a short-lived bearer token held in memory; browsers and the admin
// dashboard carry an httpOnly cookie.
func Authenticate(tokens TokenParser, sessions SessionResolver) gin.HandlerFunc {
	return func(c *gin.Context) {
		if authorization := strings.TrimSpace(c.GetHeader("Authorization")); strings.HasPrefix(authorization, "Bearer ") {
			token := strings.TrimSpace(strings.TrimPrefix(authorization, "Bearer "))
			if token == "" {
				httpx.Fail(c, slog.Default(), apperrors.Unauthorized("missing bearer token"))
				return
			}
			actor, err := tokens.ParseToken(token)
			if err != nil {
				httpx.Fail(c, slog.Default(), err)
				return
			}
			actor.Via = "telegram"
			c.Set(actorContextKey, actor)
			c.Next()
			return
		}

		rawCookie, err := c.Cookie(sessionCookieName(c))
		if err != nil || rawCookie == "" {
			httpx.Fail(c, slog.Default(), apperrors.Unauthorized("authentication required"))
			return
		}
		actor, err := sessions.ResolveSession(rawCookie)
		if err != nil {
			httpx.Fail(c, slog.Default(), err)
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
			httpx.Fail(c, slog.Default(), apperrors.Unauthorized("authentication required"))
			return
		}
		if !actor.CanAdminister() {
			httpx.Fail(c, slog.Default(), apperrors.Forbidden("staff role required").WithDetail("role", actor.Role))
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
			httpx.Fail(c, slog.Default(), apperrors.Unauthorized("authentication required"))
			return
		}
		if !actor.CanManagePayments() {
			httpx.Fail(c, slog.Default(), apperrors.Forbidden("admin role required for payment changes").WithDetail("role", actor.Role))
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
			httpx.Fail(c, slog.Default(), apperrors.Forbidden("invalid csrf token").WithDetail("reason", "double_submit_mismatch"))
			return
		}
		c.Next()
	}
}

// RateLimit is the limiter contract the middleware depends on. The cache-backed
// implementation lives in the module that needs per-user quotas; this generic
// limiter protects public and webhook endpoints.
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
			httpx.Fail(c, slog.Default(), apperrors.RateLimited("too many requests, please retry later"))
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
		key := "user:" + actor.PublicID
		allowed, err := limiter.Allow(key, limit, window)
		if err != nil {
			slog.Default().WarnContext(c.Request.Context(), "rate limiter unavailable", slog.String("error", err.Error()))
			c.Next()
			return
		}
		if !allowed {
			c.Header("Retry-After", strconvItoa(int(window.Seconds())))
			httpx.Fail(c, slog.Default(), apperrors.RateLimited("too many requests, please retry later"))
			return
		}
		c.Next()
	}
}

// ErrMissingSessionConfig is returned when the cookie name is unknown.
var ErrMissingSessionConfig = errors.New("middleware: session cookie name is not configured")

func sessionCookieName(_ *gin.Context) string { return defaultSessionCookie }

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

func strconvItoa(v int) string {
	if v < 0 {
		v = 0
	}
	return strconv.Itoa(v)
}
