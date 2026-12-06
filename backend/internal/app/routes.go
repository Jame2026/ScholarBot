package app

import (
	"time"

	"github.com/Jame2026/ScholarBot/internal/http/controllers"
	"github.com/Jame2026/ScholarBot/internal/middleware"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	"github.com/Jame2026/ScholarBot/internal/routes"
)

// RouteDeps builds the router's dependency set from the container. This is the
// only place where controllers are constructed: `cmd/*/main.go` calls
// `wiring.New` and then asks for an engine, so controller wiring is not
// duplicated per process.
func (c *Container) RouteDeps() routes.Deps {
	base := controllers.NewBase(controllers.Dependencies{
		Identity: c.Identity,
		Catalog:  c.Catalog,
		Billing:  c.Billing,
		Log:      c.Log,
	})

	webhookController := controllers.NewWebhookController(c.Payments, c.Telegram, c.Log)
	cookieName := "scholarbot_csrf"

	var docs *controllers.DocsController
	if c.Config.App.IsLocal() {
		docs = controllers.NewDocsController(c.Config.App.OpenAPISpec, c.Log)
	}

	return routes.Deps{
		Docs:    docs,
		Log:     c.Log,
		Health:  webhookController,
		Webhook: webhookController,
		Auth: controllers.NewAuthController(
			base,
			c.Identity,
			routes.NewInitDataVerifier(c.Config.Telegram.BotToken),
			c.Cookie,
			c.PasswordAuth,
		),
		Catalog:  controllers.NewCatalogController(base),
		Progress: controllers.NewProgressController(base, c.Progress),
		Billing:  controllers.NewBillingController(base),
		Orders:   controllers.NewOrderController(base, c.Payments),
		Tutor:    controllers.NewTutorController(base, c.AI),
		Admin: controllers.NewAdminController(
			base,
			c.Admin,
			c.Identity,
			c.Billing,
			c.Payments,
			c.AI,
			c.Ingestion,
			telegram.NewRepository(c.DB),
		),
		Gate:    middleware.NewGate(routes.SessionAdapter{Store: c.SessionStore}, routes.SessionAdapter{Store: c.SessionStore}),
		Limiter: c.Limit,

		CORSOrigins:    c.Config.App.HTTP.CORSOrigins,
		TelegramSecret: c.Config.Telegram.WebhookSecret,
		CSRFCookieName: cookieName,

		// Public endpoints are throttled per IP so a crawl cannot exhaust the
		// database; webhooks get a generous budget so a gateway burst is not
		// mistaken for abuse.
		PublicRateLimit:  publicRateLimit,
		UserRateLimit:    userRateLimit,
		WebhookRateLimit: webhookRateLimit,
		RateWindow:       time.Minute,
	}
}

// Rate budgets shared by the api and bot processes.
const (
	publicRateLimit  = 120
	userRateLimit    = 120
	webhookRateLimit = 600
)
