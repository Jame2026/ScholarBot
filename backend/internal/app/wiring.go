// Package app is the composition root: it assembles the process dependency graph.
//
// ARCHITECTURE.md §5 rule 5: `internal/app/` is the only code that knows all
// modules; it injects one module's public interface into another by hand — no
// globals, no `init()`, no service locator. The graph is shared by five processes,
// so each `main.go` calls exactly one constructor from here and owns nothing but
// its process lifecycle.
package app

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/Jame2026/ScholarBot/internal/routes"

	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/modules/admin"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/billing"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	"github.com/Jame2026/ScholarBot/internal/platform/cache"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/config"
	"github.com/Jame2026/ScholarBot/internal/platform/db"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/internal/platform/logger"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
	"github.com/Jame2026/ScholarBot/internal/platform/storage"
	"github.com/Jame2026/ScholarBot/prompts"
)

// Container holds the wired application for one process. Each cmd/*/main.go
// builds it and uses the parts that process needs; nothing here is global.
type Container struct {
	Config *config.Config
	Log    *slog.Logger
	Clock  clock.Clock
	IDs    idgen.Generator

	DB    *gorm.DB
	Cache cache.Cache
	Queue queue.Queue
	Redis *redis.Client
	Store storage.Storage
	Limit *cache.Limiter

	// Module services.
	Identity      identity.Service
	PasswordAuth  identity.PasswordAuth
	Catalog       catalog.Service
	Progress      catalog.ProgressService
	Billing       billing.Service
	Payments      payments.Service
	AI            ai.Service
	Ingestion     ingestion.Service
	Notifications notifications.Service
	Telegram      *telegram.Handler
	TelegramSvc   telegram.Service
	Admin         admin.Service

	// Adapters.
	Gateways     payments.GatewayRegistry
	Bot          telegram.Client
	Prompts      *prompts.Set
	SessionStore routes.SessionStore
	Cookie       *CookieWriter
}

// New builds and validates the whole dependency graph. Every failure is a startup
// failure: no process may run half-configured.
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
		Config: cfg,
		Log:    log,
		Clock:  clock.System(),
		IDs:    idgen.New(),
	}
	container.Cookie = NewCookieWriter(cfg.Security.SessionCookieName, cfg.App.IsProduction())

	if err := container.initPlatform(ctx, cfg); err != nil {
		return nil, err
	}
	if err := container.initModules(cfg); err != nil {
		return nil, err
	}
	return container, nil
}

// initPlatform builds the cross-cutting infrastructure.
func (c *Container) initPlatform(ctx context.Context, cfg *config.Config) error {
	gdb, err := db.Open(ctx, cfg.DB.DSN(), db.Options{
		MaxOpenConns:    cfg.DB.MaxOpenConns,
		MaxIdleConns:    cfg.DB.MaxIdleConns,
		ConnMaxLifetime: cfg.DB.ConnMaxLifetime,
		LogLevel:        cfg.App.LogLevel,
	})
	if err != nil {
		return err
	}
	c.DB = gdb

	// Redis in staging/production, in-memory locally. The config layer already
	// refuses to start production without Redis.
	if cfg.Redis.Enabled() {
		redisCache, cacheErr := cache.NewRedis(cfg.Redis.Addr, cfg.Redis.Password, cfg.Redis.DB, cfg.Redis.TLS)
		if cacheErr != nil {
			return cacheErr
		}
		c.Cache = redisCache
		client := redis.NewClient(&redis.Options{
			Addr:     cfg.Redis.Addr,
			Password: cfg.Redis.Password,
			DB:       cfg.Redis.DB,
		})
		c.Redis = client
		c.Queue = queue.NewRedis(client, 4, c.Log)
	} else {
		c.Cache = cache.NewMemory()
		c.Queue = queue.NewMemory(c.Log)
	}
	c.Limit = cache.NewLimiter(c.Cache)

	if cfg.Storage.Driver == "memory" {
		c.Store = storage.NewMemory()
	} else {
		local, storageErr := storage.NewLocal(cfg.Storage.LocalPath)
		if storageErr != nil {
			return storageErr
		}
		c.Store = local
	}

	// A missing prompt template is a deploy bug, not a per-request error.
	promptSet, err := prompts.Load()
	if err != nil {
		return err
	}
	c.Prompts = promptSet
	return nil
}

// initModules builds the domain modules in dependency order.
func (c *Container) initModules(cfg *config.Config) error {
	identityService := identity.NewService(
		identity.NewUserRepository(c.DB),
		identity.NewTelegramAccountRepository(c.DB),
		identity.NewTokenRepository(c.DB),
		identity.NewRoleRepository(c.DB),
		c.IDs,
		c.Clock,
		c.Log,
		cfg.Security.SessionTTL,
	)
	c.Identity = identityService
	c.PasswordAuth = identity.NewPasswordAuth(
		identity.NewCredentialRepository(c.DB),
		identity.NewUserRepository(c.DB),
		identity.NewRoleRepository(c.DB),
		identityService,
		c.IDs,
	)
	c.SessionStore = newSessionStore(identityService)

	c.Catalog = catalog.NewService(catalog.NewRepository(c.DB), c.Clock, c.Log)
	c.Progress = catalog.NewProgressService(catalog.NewProgressRepository(c.DB), c.Clock, c.Log)

	billingService := billing.NewService(
		billing.NewRepository(c.DB),
		billing.GormTransactor{DB: c.DB, Repo: billing.NewRepository(c.DB)},
		c.Cache,
		c.IDs,
		c.Clock,
		c.Log,
		3*24*time.Hour,
	)
	c.Billing = billingService

	gateways, err := buildGateways(cfg)
	if err != nil {
		return err
	}
	c.Gateways = gateways

	// The bot client is optional: local development runs without a token.
	if cfg.Telegram.Enabled() {
		bot, botErr := newBotClient(cfg)
		if botErr != nil {
			return botErr
		}
		c.Bot = bot
	}

	notificationsService := notifications.NewService(
		notifications.NewRepository(c.DB),
		newSender(c.Bot),
		c.Queue,
		c.Clock,
		c.Log,
		&subscriptionLister{billing: billingService},
	)
	c.Notifications = notificationsService

	aiService, err := c.buildAI(cfg, billingService)
	if err != nil {
		return err
	}
	c.AI = aiService

	ingestionService := ingestion.NewService(
		ingestion.NewRepository(c.DB),
		ingestion.GormTransactor{DB: c.DB, Repo: ingestion.NewRepository(c.DB)},
		ingestion.NewRegistry(ingestion.Docx{}).For,
		&embeddingEnqueuer{jobs: c.Queue},
		ingestion.Config{AutoPublish: cfg.Ingest.AutoPublish},
		c.Clock,
		c.Log,
	)
	c.Ingestion = ingestionService

	telegramRepo := telegram.NewRepository(c.DB)
	c.Telegram = telegram.NewHandler(telegram.HandlerDeps{
		Repo:       telegramRepo,
		Identity:   identityService,
		Client:     c.Bot,
		Notifier:   notificationsService,
		Catalog:    &catalogReader{service: c.Catalog},
		Tutor:      &tutorEnqueuer{jobs: c.Queue},
		Locale:     &localeTranslator{},
		Jobs:       c.Queue,
		Clock:      c.Clock,
		Log:        c.Log,
		MiniAppURL: cfg.Telegram.MiniAppURL,
	})
	c.TelegramSvc = telegram.NewService(
		telegramRepo,
		c.Bot,
		&entitlementReader{billing: billingService},
		&accountLookup{identity: identityService},
		c.Clock,
		c.Log,
	)

	paymentsRepo := payments.NewRepository(c.DB)
	paymentsService := payments.NewService(
		paymentsRepo,
		payments.GormTransactor{DB: c.DB, Repo: paymentsRepo},
		c.Gateways,
		&priceQuoter{billing: billingService},
		&paidOrderHandler{billing: billingService},
		c.Queue,
		c.IDs,
		c.Clock,
		c.Log,
		cfg.Payments.OrderTTL,
	)
	c.Payments = paymentsService

	c.Admin = admin.NewService(admin.NewRepository(c.DB), admin.Collaborators{
		Users:         admin.IdentityAdapter{Service: identityService},
		Billing:       admin.BillingAdapter{Service: billingService},
		Payments:      admin.PaymentAdapter{Service: paymentsService},
		Catalog:       admin.CatalogAdapter{Service: c.Catalog},
		AI:            admin.AIAdapter{Service: aiService},
		Notifications: admin.NotificationsAdapter{Service: notificationsService},
	}, c.Log)

	return nil
}

// buildAI selects the real provider or the deterministic fake.
func (c *Container) buildAI(cfg *config.Config, billingService billing.Service) (ai.Service, error) {
	var llmClient ai.LLMClient
	var embedder ai.Embedder

	if cfg.LLM.Enabled {
		client, err := newLLMClient(cfg)
		if err != nil {
			return nil, err
		}
		emb, embErr := newEmbedder(cfg)
		if embErr != nil {
			return nil, embErr
		}
		llmClient, embedder = client, emb
	} else {
		// The fake provider is the default so local runs and every test never touch
		// a real model.
		llmClient = &ai.FakeClient{}
		embedder = &ai.FakeEmbedder{Dimension: cfg.LLM.EmbeddingDimensions}
	}

	aiRepo := ai.NewRepository(c.DB)
	return ai.NewService(
		aiRepo,
		llmClient,
		embedder,
		ai.NewVectorRetriever(aiRepo, embedder),
		&lessonSource{catalog: c.Catalog},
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
	), nil
}

// Close releases every resource the container holds.
func (c *Container) Close(ctx context.Context) error {
	var firstErr error
	record := func(err error) {
		if err != nil && firstErr == nil {
			firstErr = err
		}
	}
	if c.Queue != nil {
		record(c.Queue.Shutdown(ctx))
	}
	if c.Cache != nil {
		record(c.Cache.Close())
	}
	if c.Redis != nil {
		record(c.Redis.Close())
	}
	if c.DB != nil {
		record(db.Close(c.DB))
	}
	return firstErr
}

// MustValidateEnv fails when a required value is missing, for processes that
// cannot run at all without it (the bot needs a token; nothing else does).
func MustValidateEnv(c *Container) error {
	if c.Config.Telegram.BotToken == "" {
		return fmt.Errorf("wiring: TELEGRAM_BOT_TOKEN is required to run the bot process")
	}
	return nil
}
