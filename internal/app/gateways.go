package app

import (
	"context"
	"fmt"
	"strings"

	"github.com/Jame2026/ScholarBot/internal/config"
	"github.com/Jame2026/ScholarBot/internal/modules/notifications"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
	"github.com/Jame2026/ScholarBot/internal/modules/payments/adapters/fake"
	"github.com/Jame2026/ScholarBot/internal/modules/payments/adapters/khqr"
	"github.com/Jame2026/ScholarBot/internal/modules/payments/adapters/payway"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
)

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
			// The fake gateway is only registered outside production so a
			// misconfiguration can never let a real student "pay" with it.
			if cfg.App.IsProduction() {
				return nil, fmt.Errorf("app: the fake payment gateway must never be enabled in production")
			}
			adapters = append(adapters, fake.New("fake"))
		default:
			return nil, fmt.Errorf("app: no adapter for payment provider %q", name)
		}
	}

	// Without any configured provider, local development still needs a checkout
	// path; production validation already guarantees a provider is configured.
	if len(adapters) == 0 {
		if cfg.App.IsProduction() {
			return nil, fmt.Errorf("app: at least one payment provider must be enabled in production")
		}
		adapters = append(adapters, fake.New("fake"))
	}

	return payments.NewRegistry(adapters), nil
}

// newNotificationSender adapts the Telegram client to the notification sender
// contract. When the bot is not configured (local development), deliveries are
// discarded instead of failing every outbox row.
func newNotificationSender(bot telegram.Client) notifications.Sender {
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
	body := renderNotification(msg)
	return s.bot.SendMessage(ctx, chatIDFor(msg), body)
}

// chatIDFor uses the payload's chat id when present. In production the identity
// module supplies the real chat id; the number is carried in the payload because
// notifications never store provider identifiers.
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

// renderNotification builds the Khmer message body for a delivery. Real copy
// comes from the i18n catalogs; this fallback keeps the outbox functional while
// a template is missing.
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
