// Package config loads and validates the typed application configuration from
// environment variables. Loading fails fast: a missing or malformed required
// value stops the process at startup instead of surfacing later as a runtime
// failure. Tests inject their own getenv function via LoadFrom.
package config

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// Environment names understood by APP_ENV.
const (
	EnvLocal      = "local"
	EnvStaging    = "staging"
	EnvProduction = "production"
)

// Config is the fully validated configuration tree.
type Config struct {
	App      App
	DB       DB
	Redis    Redis
	Telegram Telegram
	Payments Payments
	LLM      LLM
	Ingest   Ingest
	Storage  Storage
	Security Security
}

// App holds process-level settings.
type App struct {
	Env          string
	Name         string
	LogLevel     string
	Timezone     string
	PublicWebURL string
	HTTP         HTTP
	// OpenAPISpec is the spec file served at /docs in local.
	OpenAPISpec string
}

// HTTP holds the server timeouts and CORS allowlist.
type HTTP struct {
	Addr         string
	ReadTimeout  time.Duration
	WriteTimeout time.Duration
	IdleTimeout  time.Duration
	CORSOrigins  []string
}

// IsProduction reports whether the process runs against production data.
func (a App) IsProduction() bool { return a.Env == EnvProduction }

// IsLocal reports whether the process runs on a developer machine.
func (a App) IsLocal() bool { return a.Env == EnvLocal }

// DB holds PostgreSQL connection settings.
type DB struct {
	Host            string
	Port            int
	User            string
	Password        string
	Name            string
	SSLMode         string
	MaxOpenConns    int
	MaxIdleConns    int
	ConnMaxLifetime time.Duration
}

// DSN renders a libpq-compatible connection string with escaped credentials.
func (d DB) DSN() string {
	u := url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(d.User, d.Password),
		Host:   fmt.Sprintf("%s:%d", d.Host, d.Port),
		Path:   "/" + d.Name,
	}
	q := url.Values{}
	q.Set("sslmode", d.SSLMode)
	u.RawQuery = q.Encode()
	return u.String()
}

// Redis holds cache and queue connection settings. An empty Addr selects the
// in-memory drivers, which are only acceptable outside production.
type Redis struct {
	Addr     string
	Password string
	DB       int
	TLS      bool
}

// Enabled reports whether a Redis address was configured.
func (r Redis) Enabled() bool { return strings.TrimSpace(r.Addr) != "" }

// Telegram holds bot and channel settings.
type Telegram struct {
	BotToken             string
	WebhookSecret        string
	WebhookURL           string
	MiniAppURL           string
	BroadcastChannelID   string
	SubscribersChannelID string
}

// WebhookRateLimit returns the per-minute webhook budget for the bot process.
// A broadcast burst can be large, so it is generous but still bounded.
func (t Telegram) WebhookRateLimit() int { return 600 }

// Enabled reports whether the bot token was configured.
func (t Telegram) Enabled() bool { return t.BotToken != "" }

// Payments holds the gateway configuration for every configured provider.
type Payments struct {
	DefaultProvider  string
	DefaultCurrency  string
	OrderTTL         time.Duration
	WebhookTolerance time.Duration
	EnabledProviders []string
	Providers        map[string]ProviderConfig
}

// ProviderConfig is the generic credential set a gateway adapter needs.
type ProviderConfig struct {
	Name          string
	BaseURL       string
	APIKey        string
	MerchantID    string
	WebhookSecret string
	Sandbox       bool
}

// Enabled reports whether any provider is configured.
func (p Payments) Enabled() bool { return len(p.EnabledProviders) > 0 }

// LLM holds the provider-agnostic model gateway settings.
type LLM struct {
	Enabled             bool
	Provider            string
	BaseURL             string
	APIKey              string
	AnswerModel         string
	CheapModel          string
	EmbeddingModel      string
	EmbeddingDimensions int
	Timeout             time.Duration
	MaxOutputTokens     int
	Temperature         float64
	MaxContextChunks    int
}

// Ingest holds the document ingestion settings.
type Ingest struct {
	SourcesPath  string
	AutoPublish  bool
	ChunkTokens  int
	ChunkOverlap int
}

// Storage holds object storage settings.
type Storage struct {
	Driver    string
	LocalPath string
}

// Security holds session settings shared by the API and admin surfaces.
type Security struct {
	SessionTTL          time.Duration
	SessionCookieName   string
	AdminBootstrapToken string
}

// Load reads the process environment and validates it.
func Load() (*Config, error) {
	return LoadFrom(os.Getenv)
}

// LoadFrom reads configuration through getenv. It is exported so tests can
// build a configuration without mutating the process environment.
func LoadFrom(getenv func(string) string) (*Config, error) {
	r := &reader{getenv: getenv}
	var errs []error

	cfg := &Config{
		App: App{
			Env:          r.enum("APP_ENV", EnvLocal, &errs, EnvLocal, EnvStaging, EnvProduction),
			Name:         r.str("APP_NAME", "scholarbot"),
			LogLevel:     r.enum("APP_LOG_LEVEL", "info", &errs, "debug", "info", "warn", "error"),
			Timezone:     r.str("APP_TIMEZONE", "Asia/Phnom_Penh"),
			PublicWebURL: r.str("APP_PUBLIC_WEB_URL", "http://localhost:3000"),
			HTTP: HTTP{
				Addr:         r.str("APP_HTTP_ADDR", ":8080"),
				ReadTimeout:  r.duration("APP_HTTP_READ_TIMEOUT", 10*time.Second, &errs),
				WriteTimeout: r.duration("APP_HTTP_WRITE_TIMEOUT", 20*time.Second, &errs),
				IdleTimeout:  r.duration("APP_HTTP_IDLE_TIMEOUT", 60*time.Second, &errs),
				CORSOrigins:  r.csv("APP_CORS_ORIGINS"),
			},
			OpenAPISpec: r.str("APP_OPENAPI_SPEC", "../docs/openapi/openapi.yaml"),
		},
		DB: DB{
			Host:            r.str("DB_HOST", "localhost"),
			Port:            r.inRange("DB_PORT", 5432, 1, 65535, &errs),
			User:            r.str("DB_USER", "scholarbot"),
			Password:        r.str("DB_PASSWORD", ""),
			Name:            r.str("DB_NAME", "scholarbot"),
			SSLMode:         r.enum("DB_SSLMODE", "disable", &errs, "disable", "require", "verify-ca", "verify-full"),
			MaxOpenConns:    r.inRange("DB_MAX_OPEN_CONNS", 20, 1, 500, &errs),
			MaxIdleConns:    r.inRange("DB_MAX_IDLE_CONNS", 10, 0, 500, &errs),
			ConnMaxLifetime: r.duration("DB_CONN_MAX_LIFETIME", 30*time.Minute, &errs),
		},
		Redis: Redis{
			Addr:     r.str("REDIS_ADDR", ""),
			Password: r.str("REDIS_PASSWORD", ""),
			DB:       r.inRange("REDIS_DB", 0, 0, 15, &errs),
			TLS:      r.boolean("REDIS_TLS", false, &errs),
		},
		Telegram: Telegram{
			BotToken:             r.str("TELEGRAM_BOT_TOKEN", ""),
			WebhookSecret:        r.str("TELEGRAM_WEBHOOK_SECRET", ""),
			WebhookURL:           r.str("TELEGRAM_WEBHOOK_URL", ""),
			MiniAppURL:           r.str("TELEGRAM_MINIAPP_URL", ""),
			BroadcastChannelID:   r.str("TELEGRAM_BROADCAST_CHANNEL_ID", ""),
			SubscribersChannelID: r.str("TELEGRAM_SUBSCRIBERS_CHANNEL_ID", ""),
		},
		Payments: Payments{
			DefaultProvider:  r.str("PAYMENT_DEFAULT_PROVIDER", "khqr"),
			DefaultCurrency:  r.currency("PAYMENT_DEFAULT_CURRENCY", "USD", &errs),
			OrderTTL:         r.duration("PAYMENT_ORDER_TTL", 30*time.Minute, &errs),
			WebhookTolerance: r.duration("PAYMENT_WEBHOOK_TOLERANCE", 5*time.Minute, &errs),
			EnabledProviders: r.csv("PAYMENT_ENABLED_PROVIDERS"),
			Providers:        map[string]ProviderConfig{},
		},
		LLM: LLM{
			Enabled:             r.boolean("LLM_ENABLED", false, &errs),
			Provider:            r.str("LLM_PROVIDER", "openai"),
			BaseURL:             r.str("LLM_BASE_URL", "https://api.openai.com/v1"),
			APIKey:              r.str("LLM_API_KEY", ""),
			AnswerModel:         r.str("LLM_ANSWER_MODEL", ""),
			CheapModel:          r.str("LLM_CHEAP_MODEL", ""),
			EmbeddingModel:      r.str("LLM_EMBEDDING_MODEL", "text-embedding-3-small"),
			EmbeddingDimensions: r.inRange("LLM_EMBEDDING_DIMENSIONS", 1536, 1, 8192, &errs),
			Timeout:             r.duration("LLM_TIMEOUT", 45*time.Second, &errs),
			MaxOutputTokens:     r.inRange("LLM_MAX_OUTPUT_TOKENS", 1024, 1, 32000, &errs),
			Temperature:         r.float("LLM_TEMPERATURE", 0.2, 0, 2, &errs),
			MaxContextChunks:    r.inRange("LLM_MAX_CONTEXT_CHUNKS", 8, 1, 50, &errs),
		},
		Ingest: Ingest{
			SourcesPath:  r.str("INGEST_SOURCES_PATH", "./uploads/sources"),
			AutoPublish:  r.boolean("INGEST_AUTO_PUBLISH", false, &errs),
			ChunkTokens:  r.inRange("INGEST_CHUNK_TOKENS", 400, 20, 4000, &errs),
			ChunkOverlap: r.inRange("INGEST_CHUNK_OVERLAP", 60, 0, 1000, &errs),
		},
		Storage: Storage{
			Driver:    r.enum("STORAGE_DRIVER", "local", &errs, "local", "memory"),
			LocalPath: r.str("STORAGE_LOCAL_PATH", "./uploads"),
		},
		Security: Security{
			SessionTTL:          r.duration("SESSION_TTL", 720*time.Hour, &errs),
			SessionCookieName:   r.str("SESSION_COOKIE_NAME", "scholarbot_session"),
			AdminBootstrapToken: r.str("ADMIN_BOOTSTRAP_TOKEN", ""),
		},
	}

	// Provider credentials are parsed only for providers listed as enabled, so a
	// typo cannot silently produce a partially configured gateway.
	for _, name := range cfg.Payments.EnabledProviders {
		prefix := "PAYMENT_" + strings.ToUpper(strings.ReplaceAll(name, "-", "_"))
		cfg.Payments.Providers[name] = ProviderConfig{
			Name:          name,
			BaseURL:       r.str(prefix+"_BASE_URL", ""),
			APIKey:        r.str(prefix+"_API_KEY", ""),
			MerchantID:    r.str(prefix+"_MERCHANT_ID", ""),
			WebhookSecret: r.str(prefix+"_WEBHOOK_SECRET", ""),
			Sandbox:       r.boolean(prefix+"_SANDBOX", true, &errs),
		}
	}

	cfg.validate(&errs)

	if len(errs) > 0 {
		return nil, fmt.Errorf("invalid configuration: %w", errors.Join(errs...))
	}
	return cfg, nil
}

// validate enforces the cross-field rules that cannot be expressed per key.
func (c *Config) validate(errs *[]error) {
	if c.DB.Host == "" {
		*errs = append(*errs, errors.New("DB_HOST is required"))
	}
	if c.DB.Name == "" {
		*errs = append(*errs, errors.New("DB_NAME is required"))
	}
	if c.App.IsProduction() {
		if !c.Redis.Enabled() {
			*errs = append(*errs, errors.New("REDIS_ADDR is required in production"))
		}
		if strings.TrimSpace(c.DB.Password) == "" {
			*errs = append(*errs, errors.New("DB_PASSWORD is required in production"))
		}
		if c.Payments.Enabled() {
			if _, ok := c.Payments.Providers[c.Payments.DefaultProvider]; !ok {
				*errs = append(*errs, fmt.Errorf("PAYMENT_DEFAULT_PROVIDER %q is not listed in PAYMENT_ENABLED_PROVIDERS", c.Payments.DefaultProvider))
			}
		}
	}
	for name, p := range c.Payments.Providers {
		if strings.TrimSpace(p.BaseURL) == "" {
			*errs = append(*errs, fmt.Errorf("%s_BASE_URL is required when the provider is enabled", "PAYMENT_"+strings.ToUpper(strings.ReplaceAll(name, "-", "_"))))
		}
		if strings.TrimSpace(p.WebhookSecret) == "" && !p.Sandbox {
			*errs = append(*errs, fmt.Errorf("%s_WEBHOOK_SECRET is required outside sandbox", "PAYMENT_"+strings.ToUpper(strings.ReplaceAll(name, "-", "_"))))
		}
	}
	if c.Telegram.BotToken != "" && c.Telegram.WebhookSecret == "" {
		*errs = append(*errs, errors.New("TELEGRAM_WEBHOOK_SECRET is required when TELEGRAM_BOT_TOKEN is set"))
	}
	if c.LLM.Enabled {
		if c.LLM.APIKey == "" {
			*errs = append(*errs, errors.New("LLM_API_KEY is required when LLM_ENABLED is true"))
		}
		if c.LLM.AnswerModel == "" {
			*errs = append(*errs, errors.New("LLM_ANSWER_MODEL is required when LLM_ENABLED is true"))
		}
	}
	if c.Ingest.ChunkOverlap >= c.Ingest.ChunkTokens {
		*errs = append(*errs, errors.New("INGEST_CHUNK_OVERLAP must be smaller than INGEST_CHUNK_TOKENS"))
	}
}

// reader reads and parses environment values, collecting errors instead of
// panicking so a single Load call reports every problem at once.
type reader struct {
	getenv func(string) string
}

func (r *reader) str(key, def string) string {
	if v := strings.TrimSpace(r.getenv(key)); v != "" {
		return v
	}
	return def
}

func (r *reader) enum(key, def string, errs *[]error, allowed ...string) string {
	v := strings.ToLower(r.str(key, def))
	for _, candidate := range allowed {
		if v == candidate {
			return v
		}
	}
	*errs = append(*errs, fmt.Errorf("%s must be one of %s, got %q", key, strings.Join(allowed, "|"), v))
	return def
}

func (r *reader) int(key string, def int, errs *[]error) int {
	v := strings.TrimSpace(r.getenv(key))
	if v == "" {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		*errs = append(*errs, fmt.Errorf("%s must be an integer, got %q", key, v))
		return def
	}
	return n
}

func (r *reader) inRange(key string, def, lowest, highest int, errs *[]error) int {
	n := r.int(key, def, errs)
	if n < lowest || n > highest {
		*errs = append(*errs, fmt.Errorf("%s must be between %d and %d, got %d", key, lowest, highest, n))
		return def
	}
	return n
}

func (r *reader) float(key string, def, lowest, highest float64, errs *[]error) float64 {
	v := strings.TrimSpace(r.getenv(key))
	if v == "" {
		return def
	}
	f, err := strconv.ParseFloat(v, 64)
	if err != nil {
		*errs = append(*errs, fmt.Errorf("%s must be a number, got %q", key, v))
		return def
	}
	if f < lowest || f > highest {
		*errs = append(*errs, fmt.Errorf("%s must be between %v and %v, got %v", key, lowest, highest, f))
		return def
	}
	return f
}

func (r *reader) boolean(key string, def bool, errs *[]error) bool {
	v := strings.TrimSpace(r.getenv(key))
	if v == "" {
		return def
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		*errs = append(*errs, fmt.Errorf("%s must be a boolean, got %q", key, v))
		return def
	}
	return b
}

func (r *reader) duration(key string, def time.Duration, errs *[]error) time.Duration {
	v := strings.TrimSpace(r.getenv(key))
	if v == "" {
		return def
	}
	d, err := time.ParseDuration(v)
	if err != nil {
		*errs = append(*errs, fmt.Errorf("%s must be a duration such as 30s, got %q", key, v))
		return def
	}
	if d <= 0 {
		*errs = append(*errs, fmt.Errorf("%s must be positive, got %s", key, d))
		return def
	}
	return d
}

func (r *reader) csv(key string) []string {
	raw := strings.TrimSpace(r.getenv(key))
	if raw == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func (r *reader) currency(key, def string, errs *[]error) string {
	v := strings.ToUpper(r.str(key, def))
	switch v {
	case "USD", "KHR":
		return v
	default:
		*errs = append(*errs, fmt.Errorf("%s must be USD or KHR, got %q", key, v))
		return def
	}
}
