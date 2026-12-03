package app

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
)

// CookieWriter sets and clears the httpOnly session cookie. Tokens are never
// stored in localStorage or sessionStorage: the cookie is the only browser
// credential, and it is httpOnly, Secure outside local development and
// SameSite=Lax so top-level navigation works while cross-site POSTs are blocked.
type CookieWriter struct {
	name   string
	secure bool
}

// SameSiteLax is used for the session cookie: the Mini App runs inside a
// cross-site iframe, but it authenticates with an in-memory bearer token, while
// the cookie serves normal browser navigation.
const SameSiteLax = http.SameSiteLaxMode

// SetSessionCookie writes the session cookie.
func (w *CookieWriter) SetSessionCookie(c *gin.Context, rawToken string, expiresAt time.Time) {
	if w == nil {
		return
	}
	ttl := int(time.Until(expiresAt).Seconds())
	if ttl < 1 {
		ttl = 1
	}
	c.SetSameSite(SameSiteLax)
	c.SetCookie(w.name, rawToken, ttl, "/", "", w.secure, true)
}

// ClearSessionCookie expires the session cookie.
func (w *CookieWriter) ClearSessionCookie(c *gin.Context) {
	if w == nil {
		return
	}
	c.SetSameSite(SameSiteLax)
	c.SetCookie(w.name, "", -1, "/", "", w.secure, true)
}

// TelegramRepo exposes the bot repository to the admin controller.
func (c *Container) TelegramRepo() telegram.Repository {
	return telegram.NewRepository(c.DB)
}
