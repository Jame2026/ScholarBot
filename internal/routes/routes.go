// Package routes registers every HTTP surface. Routes are grouped per surface so
// each can choose its own middleware stack: the public API, the admin API and the
// provider webhooks have different authentication and CSRF needs.
package routes

import (
	"log/slog"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/controllers"
	"github.com/Jame2026/ScholarBot/internal/middleware"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
)

// Deps are the controllers, middleware collaborators and limits the router needs.
type Deps struct {
	Log *slog.Logger
	// Health
	Health *controllers.WebhookController
	// Client API
	Auth    *controllers.AuthController
	Catalog *controllers.CatalogController
	Billing *controllers.BillingController
	Orders  *controllers.OrderController
	Tutor   *controllers.TutorController
	// Admin
	Admin *controllers.AdminController
	// Webhooks
	Webhooks *controllers.WebhookController

	Tokens   TokenParser
	Sessions SessionResolver
	Limiter  middleware.RateLimit

	TelegramSecret    string
	PaymentSecretFor  func(provider string) string
	CSRFCookieName    string
	AdminCSRFCookie   string
	PublicRateLimit   int
	// WebhooksOnly builds a receiver that serves only health and webhooks. The bot
	// process uses it so it never exposes an API surface it does not own.
	WebhooksOnly bool
	PublicRateWindow  time.Duration
	WebhookRateLimit  int
	WebhookRateWindow time.Duration
}

// TokenParser resolves bearer tokens.
type TokenParser interface {
	ParseToken(token string) (middleware.Actor, error)
}

// SessionResolver resolves cookie sessions.
type SessionResolver interface {
	ResolveSession(rawToken string) (middleware.Actor, error)
}

// Build assembles the gin engine with every surface registered.
func Build(deps Deps) *gin.Engine {
	router := gin.New()
	router.Use(
		middleware.RequestID(),
		middleware.AccessLog(deps.Log),
		middleware.Recovery(deps.Log),
		middleware.SecurityHeaders(),
	)

	health := router.Group("/healthz")
	{
		health.GET("", deps.Health.Health)
		health.GET("/readyz", deps.Health.Health)
	}

	if deps.WebhooksOnly {
		registerWebhooks(router, deps)
		return router
	}

	api := router.Group("/api/v1")
	api.Use(middleware.CORS(nil))
	{
		// Public reference data and auth.
		public := api.Group("")
		if deps.Limiter != nil {
			public.Use(middleware.RateLimitByIP(deps.Limiter, deps.PublicRateLimit, deps.PublicRateWindow))
		}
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
	auth := api.Group("")
	auth.Use(middleware.Authenticate(deps.Tokens, deps.Sessions))
	if deps.Limiter != nil {
		auth.Use(middleware.RateLimitByUser(deps.Limiter, deps.PublicRateLimit, deps.PublicRateWindow))
	}
	{
		auth.GET("/me", deps.Billing.Me)
		auth.PATCH("/me", deps.Billing.UpdateProfile)
		auth.GET("/me/subscription", deps.Billing.Subscription)
		auth.GET("/me/entitlements", deps.Billing.Entitlements)
		auth.POST("/me/subscription/cancel", deps.Billing.CancelSubscription)

		auth.POST("/orders", middleware.RequireIdempotencyKey(), deps.Orders.Create)
		auth.GET("/orders/:orderId", deps.Orders.Show)
		auth.DELETE("/orders/:orderId", deps.Orders.Cancel)

		auth.POST("/tutor/ask", deps.Tutor.Ask)
		auth.POST("/tutor/stream", deps.Tutor.Stream)
		auth.GET("/tutor/usage", deps.Tutor.Usage)
		auth.POST("/tutor/messages/:messageId/feedback", deps.Tutor.Feedback)
	}

	// Admin surface: cookie session, role gate and CSRF on mutations.
	admin := router.Group("/admin/v1")
	admin.Use(middleware.Authenticate(deps.Tokens, deps.Sessions))
	admin.Use(middleware.RequireAdmin())
	admin.Use(middleware.CSRF(deps.AdminCSRFCookie))
	{
		admin.GET("/overview", deps.Admin.Overview)

		admin.GET("/users", deps.Admin.Users)
		admin.GET("/users/:userId", deps.Admin.User)

		admin.GET("/subscriptions", deps.Admin.Subscriptions)
		admin.POST("/subscriptions/:subscriptionId/activate", deps.Admin.ActivateSubscription)
		admin.POST("/subscriptions/:subscriptionId/cancel", deps.Admin.CancelSubscription)

		admin.GET("/orders", deps.Admin.Orders)
		admin.GET("/orders/:orderId", deps.Admin.Order)
		admin.POST("/orders/:orderId/refund", deps.Admin.Refund)

		admin.GET("/lessons", deps.Admin.Lessons)
		admin.GET("/lessons/:lessonId", deps.Admin.Lesson)
		admin.POST("/lessons/:lessonId/review", deps.Admin.ReviewLesson)

		admin.GET("/ingestion-runs", deps.Admin.IngestionRuns)
		admin.GET("/ingestion-runs/:runId", deps.Admin.IngestionRun)

		admin.GET("/channel-posts", deps.Admin.ChannelPosts)

		admin.GET("/llm/requests", deps.Admin.LLMRequests)
		admin.GET("/llm/feedback", deps.Admin.Feedback)

		admin.GET("/audit-logs", deps.Admin.AuditLogs)
	}

	registerWebhooks(router, deps)

	return router
}

// registerWebhooks mounts the signature-verified provider callbacks. They carry
// no session, so a webhook can never act as a logged-in user.
func registerWebhooks(router *gin.Engine, deps Deps) {
	webhooks := router.Group("/webhooks")
	if deps.Limiter != nil && deps.WebhookRateLimit > 0 {
		webhooks.Use(middleware.RateLimitByIP(deps.Limiter, deps.WebhookRateLimit, deps.WebhookRateWindow))
	}
	webhooks.POST("/payments/:provider", deps.Webhooks.Payment)
	if deps.TelegramSecret != "" && deps.Webhooks != nil && deps.Webhooks.HasTelegram() {
		webhooks.POST("/telegram", middleware.TelegramSecretToken(deps.TelegramSecret), deps.Webhooks.Telegram)
	}
}

// ActorMapper maps an identity actor to the middleware actor type.
func ActorMapper(actor identity.Actor) middleware.Actor {
	return middleware.Actor{
		UserID:   actor.UserID,
		PublicID: actor.PublicID,
		Role:     actor.Role,
	}
}

// ensure ai package stays linked for the tutor surface.
var _ = ai.ChannelWeb
