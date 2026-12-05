package app

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/modules/payments/adapters/fake"
	"github.com/Jame2026/ScholarBot/internal/modules/payments/adapters/khqr"
	"github.com/Jame2026/ScholarBot/internal/modules/payments/adapters/payway"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
	botapi "github.com/Jame2026/ScholarBot/internal/modules/telegram/adapters/botapi"
	"github.com/Jame2026/ScholarBot/internal/platform/config"
)

// CookieWriter sets and clears the httpOnly session cookie.
//
// The cookie is the only browser credential: tokens are never stored in
// localStorage. It is httpOnly, Secure outside local development, and
// SameSite=Lax so top-level navigation works while cross-site POSTs are blocked.
type CookieWriter struct {
	name   string
	secure bool
}

// NewCookieWriter builds the session cookie writer.
func NewCookieWriter(cookieName string, secure bool) *CookieWriter {
	if cookieName == "" {
		cookieName = "scholarbot_session"
	}
	return &CookieWriter{name: cookieName, secure: secure}
}

// SetSessionCookie writes the session cookie.
func (w *CookieWriter) SetSessionCookie(c *gin.Context, rawToken string, expiresAt time.Time) {
	if w == nil {
		return
	}
	ttl := int(time.Until(expiresAt).Seconds())
	if ttl < 1 {
		ttl = 1
	}
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(w.name, rawToken, ttl, "/", "", w.secure, true)
}

// ClearSessionCookie expires the session cookie.
func (w *CookieWriter) ClearSessionCookie(c *gin.Context) {
	if w == nil {
		return
	}
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(w.name, "", -1, "/", "", w.secure, true)
}

// buildGateways constructs the configured payment adapters. The provider list is
// configuration, so adding a gateway means adding an adapter and an env entry,
// never changing payment services.
func buildGateways(cfg *config.Config) (payments.GatewayRegistry, error) {
	adapters := make([]payments.Gateway, 0, len(cfg.Payments.EnabledProviders))

	for _, name := range cfg.Payments.EnabledProviders {
		providerCfg, ok := cfg.Payments.Providers[name]
		if !ok {
			continue
		}
		switch strings.ToLower(name) {
		case "khqr":
			client, err := khqr.New(khqr.Config{
				BaseURL:       providerCfg.BaseURL,
				APIKey:        providerCfg.APIKey,
				MerchantID:    providerCfg.MerchantID,
				WebhookSecret: providerCfg.WebhookSecret,
				Sandbox:       providerCfg.Sandbox,
			})
			if err != nil {
				return nil, err
			}
			adapters = append(adapters, client)
		case "payway":
			client, err := payway.New(payway.Config{
				BaseURL:       providerCfg.BaseURL,
				APIKey:        providerCfg.APIKey,
				MerchantID:    providerCfg.MerchantID,
				WebhookSecret: providerCfg.WebhookSecret,
				Sandbox:       providerCfg.Sandbox,
			})
			if err != nil {
				return nil, err
			}
			adapters = append(adapters, client)
		case "fake":
			// The fake gateway is never available in production: a misconfiguration
			// must not let a real student "pay" with it.
			if cfg.App.IsProduction() {
				return nil, fmt.Errorf("wiring: the fake payment gateway must never be enabled in production")
			}
			adapters = append(adapters, fake.New("fake"))
		default:
			return nil, fmt.Errorf("wiring: no adapter for payment provider %q", name)
		}
	}

	// Without a configured provider, local development still needs a checkout path;
	// the config layer already guarantees production has one.
	if len(adapters) == 0 {
		if cfg.App.IsProduction() {
			return nil, fmt.Errorf("wiring: at least one payment provider must be enabled in production")
		}
		adapters = append(adapters, fake.New("fake"))
	}
	return payments.NewRegistry(adapters), nil
}

// newBotClient builds the Telegram Bot API adapter.
func newBotClient(cfg *config.Config) (telegram.Client, error) {
	return botapi.NewBotAPIClient(cfg.Telegram.BotToken, "", nil)
}

// newSender adapts the bot client to the notification sender contract. Without a
// bot, deliveries are discarded rather than failing every outbox row.
func newSender(bot telegram.Client) notifications.Sender {
	if bot == nil {
		return discardSender{}
	}
	return telegramSender{bot: bot}
}

// telegramSender delivers notifications through the Bot API.
type telegramSender struct {
	bot telegram.Client
}

// Send delivers one notification, reporting a blocked recipient.
func (s telegramSender) Send(ctx context.Context, msg notifications.Delivery) (bool, error) {
	return s.bot.SendMessage(ctx, chatIDFor(msg), renderNotification(msg))
}

// chatIDFor reads the chat id carried in the payload. The identity module supplies
// the real value when the notification is enqueued, so this module never stores
// provider identifiers.
func chatIDFor(msg notifications.Delivery) int64 {
	if raw, ok := msg.Payload["chat_id"]; ok {
		switch value := raw.(type) {
		case float64:
			return int64(value)
		case int64:
			return value
		}
	}
	return 0
}

// renderNotification builds the Khmer body for a delivery. Real copy lives in the
// i18n catalogs; this switch is the bot-process fallback so the outbox stays
// functional when a template file is not wired in.
func renderNotification(msg notifications.Delivery) string {
	switch msg.TemplateKey {
	case notifications.TemplateSubscriptionActivated:
		return "ការជាវរបស់អ្នកត្រូវបានធ្វើឱ្យសកម្ម។ អរគុណ!"
	case notifications.TemplateSubscriptionRenewed:
		return "ការជាវរបស់អ្នកត្រូវបានបន្ត។ អរគុណ!"
	case notifications.TemplateSubscriptionExpiring:
		return "ការជាវរបស់អ្នកនឹងផុតកំណត់ឆាប់ៗនេះ។"
	case notifications.TemplateSubscriptionExpired:
		return "ការជាវរបស់អ្នកបានផុតកំណត់។ សូមបន្តដើម្បីរក្សាការចូលប្រើ។"
	case notifications.TemplatePaymentFailed:
		return "ការទូទាត់មិនបានជោគជ័យទេ។ សូមព្យាយាមម្តងទៀត។"
	case notifications.TemplateTutorAnswerReady:
		return "ចម្លើយរបស់អ្នករួចរាល់ហើយ។"
	case notifications.TemplateChannelInvite:
		return "អ្នកអាចចូលរួមឆានែលសម្រាប់សមាជិកបានហើយ។"
	case notifications.TemplateQuotaReached:
		return "អ្នកបានប្រើសំណួរប្រចាំថ្ងៃអស់ហើយ។"
	default:
		return "សេចក្ដីជូនដំណឹងថ្មីពី ScholarBot។"
	}
}

// discardSender drops notifications when no bot token is configured.
type discardSender struct{}

// Send discards the notification.
func (discardSender) Send(context.Context, notifications.Delivery) (bool, error) {
	return false, nil
}
