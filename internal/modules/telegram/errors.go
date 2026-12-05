package telegram

import "errors"

// Sentinel errors for bot conditions. Handlers turn these into localized
// messages; they never reach the student as raw text.
var (
	// ErrBotNotConfigured reports a bot operation attempted without a token, which
	// is the local-development default.
	ErrBotNotConfigured = errors.New("telegram: bot client is not configured")

	// ErrRecipientBlocked reports a 403 from Telegram: the student stopped the bot,
	// so sending must stop and the account must be marked.
	ErrRecipientBlocked = errors.New("telegram: recipient blocked the bot")

	// ErrUnauthorizedWebhook reports a webhook whose secret token did not verify.
	ErrUnauthorizedWebhook = errors.New("telegram: invalid webhook secret token")
)
