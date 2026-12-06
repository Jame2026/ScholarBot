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
	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
	"github.com/Jame2026/ScholarBot/internal/middleware"
)

// Deps are everything the router needs, injected by the process.
type Deps struct {
	Log *slog.Logger

	// Controllers, one per surface area.
	Health   *controllers.WebhookController
	Auth     *controllers.AuthController
	Catalog  *controllers.CatalogController
	Progress *controllers.ProgressController
	Billing  *controllers.BillingController
	Orders   *controllers.OrderController
	Tutor    *controllers.TutorController
	Admin    *controllers.AdminController
	Webhook  *controllers.WebhookController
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
		public.POST("/auth/login", deps.Auth.Login)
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
		authed.GET("/me", need(authz.ProfileReadOwn), deps.Billing.Me)
		authed.PATCH("/me", need(authz.ProfileUpdateOwn), deps.Billing.UpdateProfile)
		authed.GET("/me/subscription", need(authz.SubscriptionReadOwn), deps.Billing.Subscription)
		authed.GET("/me/entitlements", need(authz.SubscriptionReadOwn), deps.Billing.Entitlements)
		authed.POST("/me/subscription/cancel", need(authz.SubscriptionCancelOwn), deps.Billing.CancelSubscription)
		authed.GET("/me/progress", need(authz.ProgressReadOwn), deps.Progress.Summary)
		authed.POST("/me/lessons/:lessonId/open", need(authz.ProgressUpdateOwn), deps.Progress.Open)
		authed.POST("/me/lessons/:lessonId/complete", need(authz.ProgressUpdateOwn), deps.Progress.Complete)

		authed.POST("/orders", need(authz.OrderCreateOwn), middleware.RequireIdempotencyKey(), deps.Orders.Create)
		authed.GET("/orders/:orderId", need(authz.OrderReadOwn), deps.Orders.Show)
		authed.DELETE("/orders/:orderId", need(authz.OrderCreateOwn), deps.Orders.Cancel)

		authed.POST("/tutor/ask", need(authz.TutorAsk), deps.Tutor.Ask)
		authed.POST("/tutor/stream", need(authz.TutorAsk), deps.Tutor.Stream)
		authed.GET("/tutor/usage", need(authz.TutorAsk), deps.Tutor.Usage)
		authed.POST("/tutor/messages/:messageId/feedback", need(authz.FeedbackCreate), deps.Tutor.Feedback)
	}
}

// registerAdminAPI mounts the back office: session, CSRF on mutations, and a
// permission per route. Sensitive actions are checked again in the admin service.
func registerAdminAPI(router *gin.Engine, deps Deps) {
	group := router.Group("/admin/v1")
	group.Use(deps.Gate.Authenticate())
	group.Use(middleware.CSRF(deps.CSRFCookieName))
	{
		group.GET("/overview", need(authz.DashboardRead), deps.Admin.Overview)

		group.GET("/users", need(authz.UserRead), deps.Admin.Users)
		group.GET("/users/:userId", need(authz.UserRead), deps.Admin.User)
		group.PUT("/users/:userId/roles/:role", need(authz.RoleAssign), deps.Admin.GrantRole)
		group.DELETE("/users/:userId/roles/:role", need(authz.RoleAssign), deps.Admin.RevokeRole)

		group.GET("/subscriptions", need(authz.SubscriptionReadAny), deps.Admin.Subscriptions)
		group.POST("/subscriptions/:subscriptionId/activate", need(authz.SubscriptionGrant), deps.Admin.ActivateSubscription)
		group.POST("/subscriptions/:subscriptionId/cancel", need(authz.SubscriptionCancelAny), deps.Admin.CancelSubscription)

		group.GET("/orders", need(authz.OrderReadAny), deps.Admin.Orders)
		group.GET("/orders/:orderId", need(authz.OrderReadAny), deps.Admin.Order)
		group.POST("/orders/:orderId/refund", need(authz.RefundCreate), deps.Admin.Refund)

		group.GET("/lessons", need(authz.LessonReadAny), deps.Admin.Lessons)
		group.GET("/lessons/:lessonId", need(authz.LessonReadAny), deps.Admin.Lesson)
		group.POST("/lessons/:lessonId/review", need(authz.LessonReview), deps.Admin.ReviewLesson)

		group.GET("/ingestion-runs", need(authz.IngestionRead), deps.Admin.IngestionRuns)
		group.GET("/ingestion-runs/:runId", need(authz.IngestionRead), deps.Admin.IngestionRun)

		group.GET("/channel-posts", need(authz.PostCreate), deps.Admin.ChannelPosts)

		group.GET("/llm/requests", need(authz.AIUsageRead), deps.Admin.LLMRequests)
		group.GET("/llm/feedback", need(authz.AIUsageRead), deps.Admin.Feedback)

		group.GET("/audit-logs", need(authz.AuditRead), deps.Admin.AuditLogs)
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

// need is the per-route permission guard.
var need = middleware.RequirePermission
