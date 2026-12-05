package config

import (
	"strings"
	"testing"
	"time"
)

func testEnv(overrides map[string]string) func(string) string {
	base := map[string]string{
		"APP_ENV":     "local",
		"DB_HOST":     "localhost",
		"DB_USER":     "scholarbot",
		"DB_PASSWORD": "secret",
		"DB_NAME":     "scholarbot_test",
	}
	for k, v := range overrides {
		base[k] = v
	}
	return func(key string) string { return base[key] }
}

func TestLoadDefaults(t *testing.T) {
	t.Parallel()

	cfg, err := LoadFrom(testEnv(nil))
	if err != nil {
		t.Fatalf("LoadFrom() error = %v", err)
	}
	if cfg.App.Name != "scholarbot" {
		t.Fatalf("App.Name = %q", cfg.App.Name)
	}
	if cfg.App.LogLevel != "info" {
		t.Fatalf("LogLevel = %q", cfg.App.LogLevel)
	}
	if cfg.DB.Port != 5432 {
		t.Fatalf("DB.Port = %d", cfg.DB.Port)
	}
	if cfg.Payments.DefaultCurrency != "USD" {
		t.Fatalf("currency = %q", cfg.Payments.DefaultCurrency)
	}
	if cfg.LLM.Enabled {
		t.Fatalf("LLM should be disabled by default")
	}
	if cfg.Redis.Enabled() {
		t.Fatalf("Redis should be disabled when REDIS_ADDR is empty")
	}
	if cfg.Ingest.ChunkTokens != 400 {
		t.Fatalf("ChunkTokens = %d", cfg.Ingest.ChunkTokens)
	}
}

func TestLoadRejectsInvalidValues(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name    string
		env     map[string]string
		wantSub string
	}{
		{"bad env", map[string]string{"APP_ENV": "qa"}, "APP_ENV"},
		{"bad port", map[string]string{"DB_PORT": "not-a-number"}, "DB_PORT"},
		{"port out of range", map[string]string{"DB_PORT": "70000"}, "DB_PORT"},
		{"bad duration", map[string]string{"PAYMENT_ORDER_TTL": "soon"}, "PAYMENT_ORDER_TTL"},
		{"negative duration", map[string]string{"APP_HTTP_READ_TIMEOUT": "-1s"}, "APP_HTTP_READ_TIMEOUT"},
		{"bad currency", map[string]string{"PAYMENT_DEFAULT_CURRENCY": "EUR"}, "PAYMENT_DEFAULT_CURRENCY"},
		{"overlap too large", map[string]string{"INGEST_CHUNK_TOKENS": "100", "INGEST_CHUNK_OVERLAP": "100"}, "INGEST_CHUNK_OVERLAP"},
		{"bot token without secret", map[string]string{"TELEGRAM_BOT_TOKEN": "123:abc"}, "TELEGRAM_WEBHOOK_SECRET"},
		{"llm without model", map[string]string{"LLM_ENABLED": "true", "LLM_API_KEY": "k"}, "LLM_ANSWER_MODEL"},
		{"llm without key", map[string]string{"LLM_ENABLED": "true", "LLM_ANSWER_MODEL": "m"}, "LLM_API_KEY"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			_, err := LoadFrom(testEnv(tc.env))
			if err == nil {
				t.Fatalf("expected an error for %s", tc.name)
			}
			if !strings.Contains(err.Error(), tc.wantSub) {
				t.Fatalf("error %q does not mention %q", err.Error(), tc.wantSub)
			}
		})
	}
}

func TestProductionRequiresRedisAndPassword(t *testing.T) {
	t.Parallel()

	env := testEnv(map[string]string{
		"APP_ENV":     "production",
		"DB_PASSWORD": "",
	})
	_, err := LoadFrom(env)
	if err == nil {
		t.Fatal("expected production validation errors")
	}
	msg := err.Error()
	if !strings.Contains(msg, "REDIS_ADDR") {
		t.Fatalf("error should require REDIS_ADDR: %v", err)
	}
	if !strings.Contains(msg, "DB_PASSWORD") {
		t.Fatalf("error should require DB_PASSWORD: %v", err)
	}
}

func TestProviderCredentialsAreNamespaced(t *testing.T) {
	t.Parallel()

	cfg, err := LoadFrom(testEnv(map[string]string{
		"PAYMENT_ENABLED_PROVIDERS":     "khqr,payway",
		"PAYMENT_DEFAULT_PROVIDER":      "khqr",
		"PAYMENT_KHQR_BASE_URL":         "https://sandbox.example",
		"PAYMENT_KHQR_API_KEY":          "khqr-key",
		"PAYMENT_KHQR_WEBHOOK_SECRET":   "khqr-secret",
		"PAYMENT_PAYWAY_BASE_URL":       "https://sandbox.payway.example",
		"PAYMENT_PAYWAY_WEBHOOK_SECRET": "payway-secret",
	}))
	if err != nil {
		t.Fatalf("LoadFrom() error = %v", err)
	}
	if got := cfg.Payments.Providers["khqr"].APIKey; got != "khqr-key" {
		t.Fatalf("khqr api key = %q", got)
	}
	if got := cfg.Payments.Providers["khqr"].WebhookSecret; got != "khqr-secret" {
		t.Fatalf("khqr webhook secret = %q", got)
	}
	if got := cfg.Payments.Providers["payway"].MerchantID; got != "" {
		t.Fatalf("payway merchant id = %q, want empty", got)
	}
}

func TestDSNEscapesCredentials(t *testing.T) {
	t.Parallel()

	db := DB{Host: "db.internal", Port: 5432, User: "app", Password: "p@ss:word/with?chars", Name: "scholarbot", SSLMode: "require"}
	dsn := db.DSN()
	for _, want := range []string{"postgres://", "app:", "db.internal:5432", "/scholarbot", "sslmode=require"} {
		if !strings.Contains(dsn, want) {
			t.Fatalf("DSN %q missing %q", dsn, want)
		}
	}
	if strings.Contains(dsn, "p@ss:word/with?chars") {
		t.Fatalf("DSN must escape the password: %q", dsn)
	}
}

func TestSessionAndAPIDefaults(t *testing.T) {
	t.Parallel()

	cfg, err := LoadFrom(testEnv(nil))
	if err != nil {
		t.Fatalf("LoadFrom() error = %v", err)
	}
	if cfg.Security.SessionTTL != 720*time.Hour {
		t.Fatalf("SessionTTL = %s", cfg.Security.SessionTTL)
	}
	if cfg.Security.SessionCookieName != "scholarbot_session" {
		t.Fatalf("cookie = %q", cfg.Security.SessionCookieName)
	}
	if cfg.App.HTTP.Addr != ":8080" {
		t.Fatalf("addr = %q", cfg.App.HTTP.Addr)
	}
}
