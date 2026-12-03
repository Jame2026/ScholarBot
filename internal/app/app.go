// Package app wires every collaborator together. Wiring is manual and lives here
// (called from cmd/*/main.go) so there is no global mutable state and no init()
// magic, as required by CONVENTIONS.md §2.
package app

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/config"
	"github.com/Jame2026/ScholarBot/internal/middleware"
	"github.com/Jame2026/ScholarBot/internal/modules/admin"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	botapi "github.com/Jame2026/ScholarBot/internal/modules/telegram/adapters/botapi"
	"github.com/Jame2026/ScholarBot/internal/platform/cache"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/db"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/internal/platform/logger"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
	"github.com/Jame2026/ScholarBot/internal/platform/ratelimit"
	"github.com/Jame2026/ScholarBot/internal/platform/storage"
	"github.com/Jame2026/ScholarBot/prompts"
)

// Container holds the wired application for one process. Each cmd/*/main.go
// builds it and uses the parts that process needs.
type Container struct {
	Config *Config
	Log    *slog.Logger
	Clock  clock.Clock
	IDs    idgen.Generator
	DB     *gorm.DB
	Cache  cache.Cache
	Queue  queue.Queue
	Redis  *redis.Client
	Store  storage.Storage
	// AIRepo and Embedder are kept for the embedding pipeline, which coordinates
	// catalog content with the AI store.
	AIRepo   ai.Repository
	Embedder ai.Embedder

	// Modules
	Identity      identity.Service
	Catalog       catalog.Service
	Billing       billing.Service
	Payments      payments.Service
	AI            ai.Service
	Ingestion     ingestion.Service
	Notifications notifications.Service
	Telegram      *telegram.Handler
	Admin         admin.Service

	// Adapters and cross-module collaborators
	Gateways     payments.GatewayRegistry
	TelegramBot  telegram.Client
	Prompts      *prompts.Set
	Limiter      *ratelimit.Limiter
	SessionStore SessionStore
	Cookie       *CookieWriter
}

// Config is the resolved runtime configuration.
type Config struct {
	Raw      *config.Config
	Env      string
	LogLevel string
}

// New builds and validates the whole dependency graph. Every failure here is a
// startup failure: the process must not run half-configured.
func New(ctx context.Context) (*Container, error) {
	cfg, err := config.Load()
	if err != nil {
		return nil, err
	}

	log, err := logger.New(cfg.App.Env, cfg.App.LogLevel)
	if err != nil {
		return nil, err
	}

	container := &Container{
		Config: &Config{Raw: cfg, Env: cfg.App.Env, LogLevel: cfg.App.LogLevel},
		Log:    log,
		Clock:  clock.System(),
		IDs:    idgen.New(),
	}

	// Database.
	gdb, err := db.Open(ctx, cfg.DB.DSN(), db.Options{
		MaxOpenConns:    cfg.DB.MaxOpenConns,
		MaxIdleConns:    cfg.DB.MaxIdleConns,
		ConnMaxLifetime: cfg.DB.ConnMaxLifetime,
		LogLevel:        cfg.App.LogLevel,
	})
	if err != nil {
		return nil, err
	}
	container.DB = gdb

	// Cache: Redis in staging/production, in-memory locally. The config layer
	// already refuses to start production without Redis.
	if cfg.Redis.Enabled() {
		redisCache, cacheErr := cache.NewRedis(cfg.Redis.Addr, cfg.Redis.Password, cfg.Redis.DB, cfg.Redis.TLS)
		if cacheErr != nil {
			return nil, cacheErr
		}
		container.Cache = redisCache
		client := redis.NewClient(&redis.Options{
			Addr:     cfg.Redis.Addr,
			Password: cfg.Redis.Password,
			DB:       cfg.Redis.DB,
		})
		container.Redis = client
		container.Queue = queue.NewRedis(client, 4, log)
	} else {
		container.Cache = cache.NewMemory()
		container.Queue = queue.NewMemory(log)
	}
	container.Limiter = ratelimit.New(container.Cache)

	// Object storage.
	if cfg.Storage.Driver == "memory" {
		container.Store = storage.NewMemory()
	} else {
		local, storageErr := storage.NewLocal(cfg.Storage.LocalPath)
		if storageErr != nil {
			return nil, storageErr
		}
		container.Store = local
	}

	// Prompt templates must load at startup: a missing template is a deploy bug,
	// not a per-request error.
	promptSet, err := prompts.Load()
	if err != nil {
		return nil, err
	}
	container.Prompts = promptSet
	container.Cookie = NewCookieWriter(cfg.Security.SessionCookieName, cfg.App.IsProduction())

	if err := container.wireModules(cfg); err != nil {
		return nil, err
	}
	return container, nil
}

// wireModules constructs the domain modules and their cross-module collaborators.
func (c *Container) wireModules(cfg *config.Config) error {
	transactor := billing.GormTransactor{DB: c.DB, Repo: billing.NewRepository(c.DB)}

	identityService := identity.NewService(
		identity.NewUserRepository(c.DB),
		identity.NewTelegramAccountRepository(c.DB),
		identity.NewTokenRepository(c.DB),
		c.IDs,
		c.Clock,
		c.Log,
		cfg.Security.SessionTTL,
	)
	c.Identity = identityService
	c.SessionStore = newSessionStore(identityService)

	catalogService := catalog.NewService(catalog.NewRepository(c.DB), c.Clock, c.Log)
	c.Catalog = catalogService

	// Billing needs the entitlement cache so access checks stay cheap.
	billingService := billing.NewService(
		billing.NewRepository(c.DB),
		transactor,
		c.Cache,
		c.IDs,
		c.Clock,
		c.Log,
		3*24*time.Hour,
	)
	c.Billing = billingService

	// Payment gateways are configured, not hard-coded: an enabled provider with a
	// base URL becomes an adapter.
	gateways, err := buildGateways(cfg)
	if err != nil {
		return err
	}
	c.Gateways = gateways

	// The bot client is optional: local development runs without a token.
	if cfg.Telegram.Enabled() {
		bot, botErr := botapi.NewBotAPIClient(cfg.Telegram.BotToken, "", nil)
		if botErr != nil {
			return botErr
		}
		c.TelegramBot = bot
	}

	notificationsService := notifications.NewService(
		notifications.NewRepository(c.DB),
		newNotificationSender(c.TelegramBot),
		c.Queue,
		c.Clock,
		c.Log,
	)
	c.Notifications = notificationsService

	// AI: the fake provider is selected unless LLM_ENABLED is true, so local runs
	// and tests never call a real model.
	var llmClient ai.LLMClient
	var embedder ai.Embedder
	if cfg.LLM.Enabled {
		llmClient = ai.NewHTTPClient(ai.HTTPClientConfig{
			Provider:    cfg.LLM.Provider,
			BaseURL:     cfg.LLM.BaseURL,
			APIKey:      cfg.LLM.APIKey,
			AnswerModel: cfg.LLM.AnswerModel,
			CheapModel:  cfg.LLM.CheapModel,
			Timeout:     cfg.LLM.Timeout,
		})
		embedder = ai.NewHTTPEmbedder(ai.HTTPEmbedderConfig{
			BaseURL:    cfg.LLM.BaseURL,
			APIKey:     cfg.LLM.APIKey,
			Model:      cfg.LLM.EmbeddingModel,
			Dimensions: cfg.LLM.EmbeddingDimensions,
			Timeout:    cfg.LLM.Timeout,
		})
	} else {
		llmClient = &ai.FakeClient{}
		embedder = &ai.FakeEmbedder{Dimension: cfg.LLM.EmbeddingDimensions}
	}

	aiRepo := ai.NewRepository(c.DB)
	c.AIRepo = aiRepo
	c.Embedder = embedder
	aiService := ai.NewService(
		aiRepo,
		llmClient,
		embedder,
		ai.NewVectorRetriever(aiRepo, embedder),
		&entitlementReader{billing: billingService},
		ai.Config{
			MaxOutputTokens:  cfg.LLM.MaxOutputTokens,
			Temperature:      cfg.LLM.Temperature,
			MaxContextChunks: cfg.LLM.MaxContextChunks,
			Timeout:          cfg.LLM.Timeout,
			PromptVersion:    prompts.TutorAnswerV1,
		},
		c.IDs,
		c.Clock,
		c.Log,
	)
	c.AI = aiService

	return c.wireRemaining(cfg)
}

// entitlementReader adapts billing's entitlement lookups for the AI module.
type entitlementReader struct {
	billing billing.Service
}

// LimitFor returns the numeric limit for a quota key.
func (r *entitlementReader) LimitFor(ctx context.Context, userID int64, key string) (int64, bool, error) {
	entitlements, err := r.billing.EntitlementsFor(ctx, userID)
	if err != nil {
		return 0, false, err
	}
	limit, ok := entitlements.Limit(key)
	return limit, ok, nil
}

// CanFor reports whether a boolean entitlement is granted.
func (r *entitlementReader) CanFor(ctx context.Context, userID int64, key string) (bool, error) {
	return r.billing.Can(ctx, userID, key)
}

// sessionStore adapts identity to the middleware token/session interfaces.
type sessionStore struct {
	identity identity.Service
}

// SessionStore resolves bearer tokens and cookies to an actor.
type SessionStore interface {
	ParseToken(token string) (middleware.Actor, error)
	ResolveSession(rawToken string) (middleware.Actor, error)
}

func newSessionStore(service identity.Service) SessionStore { return &sessionStore{identity: service} }

// ParseToken validates a bearer token.
func (s *sessionStore) ParseToken(token string) (middleware.Actor, error) {
	actor, err := s.identity.AuthenticateToken(context.Background(), token)
	if err != nil {
		return middleware.Actor{}, err
	}
	return toMiddlewareActor(actor), nil
}

// ResolveSession validates a cookie session.
func (s *sessionStore) ResolveSession(rawToken string) (middleware.Actor, error) {
	actor, err := s.identity.AuthenticateSession(context.Background(), rawToken)
	if err != nil {
		return middleware.Actor{}, err
	}
	return toMiddlewareActor(actor), nil
}

func toMiddlewareActor(actor *identity.Actor) middleware.Actor {
	return middleware.Actor{UserID: actor.UserID, PublicID: actor.PublicID, Role: actor.Role}
}

// Close releases every resource the container holds.
func (c *Container) Close(ctx context.Context) error {
	var firstErr error
	if c.Queue != nil {
		if err := c.Queue.Shutdown(ctx); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	if c.Cache != nil {
		if err := c.Cache.Close(); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	if c.Redis != nil {
		if err := c.Redis.Close(); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	if c.DB != nil {
		if err := db.Close(c.DB); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

// MustEnv validates that a required configuration value is present.
func MustEnv(value, name string) error {
	if value == "" {
		return fmt.Errorf("app: %s is required", name)
	}
	return nil
}
