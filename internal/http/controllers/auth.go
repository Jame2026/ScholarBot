package controllers

import (
	"context"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/http/httpx"
	"github.com/Jame2026/ScholarBot/internal/http/requests"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
)

// AuthController handles Mini App and browser login.
type AuthController struct {
	Base
	sessions SessionIssuer
	// telegramVerifier validates initData signatures with the bot token.
	telegramVerifier TelegramVerifier
	cookie           CookieWriter
}

// SessionIssuer issues and revokes sessions.
type SessionIssuer interface {
	IssueSession(ctx context.Context, userID int64, ttl time.Duration) (*identity.Session, error)
	RevokeSession(ctx context.Context, rawToken string) error
}

// TelegramVerifier validates Telegram WebApp initData and returns the profile.
type TelegramVerifier interface {
	VerifyInitData(initData string) (*identity.TelegramIdentity, error)
}

// CookieWriter sets and clears the httpOnly session cookie.
type CookieWriter interface {
	SetSessionCookie(c *gin.Context, rawToken string, expiresAt time.Time)
	ClearSessionCookie(c *gin.Context)
}

// NewAuthController builds the auth controller.
func NewAuthController(base Base, sessions SessionIssuer, verifier TelegramVerifier, cookie CookieWriter) *AuthController {
	return &AuthController{Base: base, sessions: sessions, telegramVerifier: verifier, cookie: cookie}
}

// TelegramWebApp exchanges verified Telegram initData for a session.
//
// The identity is built only from data whose signature the backend verified:
// initDataUnsafe is never trusted, as required by FRONTEND_ARCHITECTURE.md §6.
func (h *AuthController) TelegramWebApp(c *gin.Context) {
	body, ok := bind[requests.TelegramWebAppRequest](c)
	if !ok {
		return
	}
	if h.telegramVerifier == nil {
		httpx.Fail(c, h.deps.Log, apperrors.Unavailable("telegram login is not configured"))
		return
	}

	verifiedIdentity, err := h.telegramVerifier.VerifyInitData(body.InitData)
	if err != nil {
		httpx.Fail(c, h.deps.Log, apperrors.Unauthorized("telegram authentication failed").WithCause(err))
		return
	}

	user, _, err := h.deps.Identity.EnsureTelegramUser(c.Request.Context(), *verifiedIdentity)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}

	session, err := h.sessions.IssueSession(c.Request.Context(), user.ID, 0)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	if h.cookie != nil {
		h.cookie.SetSessionCookie(c, session.RawToken, session.ExpiresAt)
	}
	httpx.OK(c, identity.SessionResponse{
		Token:     session.RawToken,
		ExpiresAt: session.ExpiresAt.Format("2006-01-02T15:04:05Z07:00"),
		User:      identity.ToProfileResponse(user),
	})
}

// Logout revokes the current session and clears the cookie.
func (h *AuthController) Logout(c *gin.Context) {
	rawToken := bearerToken(c)
	if rawToken == "" {
		if cookieToken, err := c.Cookie("scholarbot_session"); err == nil {
			rawToken = cookieToken
		}
	}
	if rawToken != "" {
		if err := h.sessions.RevokeSession(c.Request.Context(), rawToken); err != nil {
			h.deps.Log.Warn("auth: failed to revoke session", "error", err.Error())
		}
	}
	if h.cookie != nil {
		h.cookie.ClearSessionCookie(c)
	}
	httpx.NoContent(c)
}

// bearerToken reads the Authorization bearer token.
func bearerToken(c *gin.Context) string {
	header := strings.TrimSpace(c.GetHeader("Authorization"))
	if strings.HasPrefix(header, "Bearer ") {
		return strings.TrimSpace(strings.TrimPrefix(header, "Bearer "))
	}
	return ""
}
