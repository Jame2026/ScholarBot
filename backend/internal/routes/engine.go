// Package routes assembles the HTTP surfaces.
//
// It deliberately does not know how the application is wired: `Deps` carries every
// controller and collaborator the engine needs, and `cmd/*/main.go` fills it in.
// That keeps this package free of construction logic and lets the api and bot
// processes mount different surfaces from the same code
// (ARCHITECTURE.md §5: `routes/` registers per surface).
package routes

import (
	"log/slog"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/controllers"
	"github.com/Jame2026/ScholarBot/internal/middleware"
)

// Deps are everything the router needs, injected by the process.
type Deps struct {
	Log *slog.Logger

	// Controllers, one per surface area.
	Health  *controllers.WebhookController
	Auth    *controllers.AuthController
	Catalog *controllers.CatalogController
	Billing *controllers.BillingController
	Orders  *controllers.OrderController
	Tutor   *controllers.TutorController
	Admin   *controllers.AdminController
	Webhook *controllers.WebhookController
	// Docs is nil outside local, which leaves /docs unmounted.
	Docs *controllers.DocsController

	// Authentication and throttling collaborators.
	Gate    *middleware.Gate
	Limiter middleware.RateLimit

	// CORSOrigin allowlist and webhook secret come from configuration.
	CORSOrigins      []string
	TelegramSecret   string
	CSRFCookieName   string
	PublicRateLimit  int
	UserRateLimit    int
	WebhookRateLimit int
	RateWindow       time.Duration
}

// Engine builds the middleware chain every surface shares.
func Engine(log *slog.Logger) *gin.Engine {
	router := gin.New()
	router.Use(
		middleware.RequestID(),
		middleware.AccessLog(log),
		middleware.Recovery(log),
		middleware.SecurityHeaders(),
	)
	return router
}

// NewAPIEngine assembles the API process: public API, authenticated student
// routes, the admin surface and provider webhooks.
func NewAPIEngine(deps Deps) *gin.Engine {
	router := Engine(deps.Log)

	registerHealth(router, deps.Health)
	registerClientAPI(router, deps)
	registerAdminAPI(router, deps)
	registerWebhooks(router, deps)
	registerDocs(router, deps.Docs)

	return router
}

func registerDocs(router *gin.Engine, docs *controllers.DocsController) {
	if docs == nil {
		return
	}
	router.GET("/docs", docs.Page)
	router.GET("/docs/openapi.yaml", docs.Spec)
}

// NewBotEngine assembles the bot process. It serves only health and the Telegram
// webhook: a receiver must never expose an API surface it does not own.
func NewBotEngine(deps Deps) *gin.Engine {
	router := Engine(deps.Log)
	registerHealth(router, deps.Health)
	registerWebhooks(router, deps)
	return router
}

// registerHealth mounts liveness and readiness.
func registerHealth(router *gin.Engine, health *controllers.WebhookController) {
	group := router.Group("/healthz")
	group.GET("", health.Health)
	group.GET("/readyz", health.Health)
}

// registerClientAPI mounts the public and authenticated student surfaces.
func registerClientAPI(router *gin.Engine, deps Deps) {
	api := router.Group("/api/v1")
	api.Use(middleware.CORS(deps.CORSOrigins))
	{
		// Public reference data and login.
		public := api.Group("")
		public.Use(middleware.RateLimitByIP(deps.Limiter, deps.PublicRateLimit, deps.RateWindow))
		public.POST("/auth/telegram-webapp", deps.Auth.TelegramWebApp)
		public.POST("/auth/logout", deps.Auth.Logout)
		public.GET("/plans", deps.Billing.Plans)
		public.GET("/grades", deps.Catalog.Grades)
		public.GET("/subjects", deps.Catalog.Subjects)
		public.GET("/chapters", deps.Catalog.Chapters)
		public.GET("/lessons", deps.Catalog.Lessons)
		public.GET("/lessons/:lessonId", deps.Catalog.Lesson)
	}

	// Authenticated student routes.
	authed := api.Group("")
	authed.Use(deps.Gate.Authenticate())
	authed.Use(middleware.RateLimitByUser(deps.Limiter, deps.UserRateLimit, deps.RateWindow))
	{
		authed.GET("/me", deps.Billing.Me)
		authed.PATCH("/me", deps.Billing.UpdateProfile)
		authed.GET("/me/subscription", deps.Billing.Subscription)
		authed.GET("/me/entitlements", deps.Billing.Entitlements)
		authed.POST("/me/subscription/cancel", deps.Billing.CancelSubscription)

		authed.POST("/orders", middleware.RequireIdempotencyKey(), deps.Orders.Create)
		authed.GET("/orders/:orderId", deps.Orders.Show)
		authed.DELETE("/orders/:orderId", deps.Orders.Cancel)

		authed.POST("/tutor/ask", deps.Tutor.Ask)
		authed.POST("/tutor/stream", deps.Tutor.Stream)
		authed.GET("/tutor/usage", deps.Tutor.Usage)
		authed.POST("/tutor/messages/:messageId/feedback", deps.Tutor.Feedback)
	}
}

// registerAdminAPI mounts the back office: cookie session, role gate and CSRF on
// mutations.
func registerAdminAPI(router *gin.Engine, deps Deps) {
	group := router.Group("/admin/v1")
	group.Use(deps.Gate.Authenticate())
	group.Use(middleware.RequireAdmin())
	group.Use(middleware.CSRF(deps.CSRFCookieName))
	{
		group.GET("/overview", deps.Admin.Overview)

		group.GET("/users", deps.Admin.Users)
		group.GET("/users/:userId", deps.Admin.User)

		group.GET("/subscriptions", deps.Admin.Subscriptions)
		group.POST("/subscriptions/:subscriptionId/activate", deps.Admin.ActivateSubscription)
		group.POST("/subscriptions/:subscriptionId/cancel", deps.Admin.CancelSubscription)

		group.GET("/orders", deps.Admin.Orders)
		group.GET("/orders/:orderId", deps.Admin.Order)
		group.POST("/orders/:orderId/refund", deps.Admin.Refund)

		group.GET("/lessons", deps.Admin.Lessons)
		group.GET("/lessons/:lessonId", deps.Admin.Lesson)
		group.POST("/lessons/:lessonId/review", deps.Admin.ReviewLesson)

		group.GET("/ingestion-runs", deps.Admin.IngestionRuns)
		group.GET("/ingestion-runs/:runId", deps.Admin.IngestionRun)

		group.GET("/channel-posts", deps.Admin.ChannelPosts)

		group.GET("/llm/requests", deps.Admin.LLMRequests)
		group.GET("/llm/feedback", deps.Admin.Feedback)

		group.GET("/audit-logs", deps.Admin.AuditLogs)
	}
}

// registerWebhooks mounts the signature-verified provider callbacks. They carry no
// session, so a webhook can never act as a logged-in user.
func registerWebhooks(router *gin.Engine, deps Deps) {
	group := router.Group("/webhooks")
	group.Use(middleware.RateLimitByIP(deps.Limiter, deps.WebhookRateLimit, deps.RateWindow))
	group.POST("/payments/:provider", deps.Webhook.Payment)
	if deps.TelegramSecret != "" && deps.Webhook.HasTelegram() {
		group.POST("/telegram", middleware.TelegramSecretToken(deps.TelegramSecret), deps.Webhook.Telegram)
	}
}
