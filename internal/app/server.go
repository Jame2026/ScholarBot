package app

import (
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/controllers"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	"github.com/Jame2026/ScholarBot/internal/routes"
)

// Router builds the HTTP engine for the API process from the wired container.
// cmd/api/main.go only manages the process lifecycle; route assembly lives here.
func (c *Container) Router() *gin.Engine {
	if c.Config.Env != "local" {
		gin.SetMode(gin.ReleaseMode)
	}

	base := controllers.NewBase(controllers.Dependencies{
		Identity: c.Identity,
		Catalog:  c.Catalog,
		Billing:  c.Billing,
		Log:      c.Log,
	})

	webhookController := controllers.NewWebhookController(c.Payments, c.Telegram, c.Log)

	return routes.Build(routes.Deps{
		Log:      c.Log,
		Health:   webhookController,
		Auth:     controllers.NewAuthController(base, c.Identity, telegram.NewInitDataVerifier(c.Config.Raw.Telegram.BotToken), c.Cookie),
		Catalog:  controllers.NewCatalogController(base),
		Billing:  controllers.NewBillingController(base),
		Orders:   controllers.NewOrderController(base, c.Payments),
		Tutor:    controllers.NewTutorController(base, c.AI),
		Admin:    controllers.NewAdminController(base, c.Admin, c.Identity, c.Billing, c.Payments, c.AI, c.Ingestion, c.TelegramRepo()),
		Webhooks: webhookController,
		Tokens:   c.SessionStore,
		Sessions: c.SessionStore,
		Limiter:  c.Limiter,
		// Public endpoints are throttled per IP; webhooks get a higher budget so a
		// gateway burst is not mistaken for abuse.
		PublicRateLimit:   120,
		PublicRateWindow:  time.Minute,
		WebhookRateLimit:  600,
		WebhookRateWindow: time.Minute,
		TelegramSecret:    c.Config.Raw.Telegram.WebhookSecret,
		AdminCSRFCookie:   "scholarbot_csrf",
	})
}

// NewCookieWriter builds the session cookie writer for the given environment.
func NewCookieWriter(cookieName string, secure bool) *CookieWriter {
	return &CookieWriter{name: cookieName, secure: secure}
}
