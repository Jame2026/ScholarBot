package telegram

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// BotAPIClient is the Bot API adapter. It is the only place that knows the
// Telegram HTTP endpoints, and it imports no third-party bot library so the
// dependency surface stays small.
type BotAPIClient struct {
	token   string
	baseURL string
	http    *http.Client
}

// NewBotAPIClient builds the adapter. The default base URL can be overridden in
// tests to point at a stub server.
func NewBotAPIClient(token, baseURL string, httpClient *http.Client) (*BotAPIClient, error) {
	if strings.TrimSpace(token) == "" {
		return nil, fmt.Errorf("telegram: bot token is required")
	}
	if baseURL == "" {
		baseURL = "https://api.telegram.org"
	}
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	return &BotAPIClient{token: token, baseURL: baseURL, http: httpClient}, nil
}

// apiResponse is the Bot API envelope.
type apiResponse struct {
	OK          bool            `json:"ok"`
	Result      json.RawMessage `json:"result"`
	ErrorCode   int             `json:"error_code"`
	Description string          `json:"description"`
	Parameters  *struct {
		RetryAfter int `json:"retry_after"`
	} `json:"parameters"`
}

// call performs one Bot API request and decodes the result.
func (c *BotAPIClient) call(ctx context.Context, method string, payload any) (json.RawMessage, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, apperrors.InternalMsg("telegram: encode %s request", method).WithCause(err)
	}

	endpoint := fmt.Sprintf("%s/bot%s/%s", strings.TrimRight(c.baseURL, "/"), c.token, method)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, apperrors.InternalMsg("telegram: build %s request", method).WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.http.Do(req)
	if err != nil {
		return nil, apperrors.Upstream("telegram: %s request failed", method).WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, apperrors.Upstream("telegram: read %s response", method).WithCause(err)
	}

	var decoded apiResponse
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return nil, apperrors.Upstream("telegram: decode %s response", method).WithCause(err)
	}
	if !decoded.OK {
		// 403 means the student blocked the bot: callers must stop sending. 429
		// means rate limited and must be retried later by the outbox.
		if decoded.ErrorCode == http.StatusForbidden {
			return nil, errBlocked
		}
		if decoded.ErrorCode == http.StatusTooManyRequests {
			retryAfter := 1
			if decoded.Parameters != nil && decoded.Parameters.RetryAfter > 0 {
				retryAfter = decoded.Parameters.RetryAfter
			}
			return nil, apperrors.RateLimited("telegram: rate limited, retry after %ds", retryAfter)
		}
		return nil, apperrors.Upstream("telegram: %s failed (%d): %s", method, decoded.ErrorCode, decoded.Description)
	}
	return decoded.Result, nil
}

// errBlocked signals that the recipient blocked the bot.
var errBlocked = fmt.Errorf("telegram: recipient blocked the bot")

// SendMessage sends HTML text, escaping nothing: callers pass already-escaped
// Khmer markup produced from i18n catalogs.
func (c *BotAPIClient) SendMessage(ctx context.Context, chatID int64, html string) (bool, error) {
	_, err := c.call(ctx, "sendMessage", map[string]any{
		"chat_id":    chatID,
		"text":       html,
		"parse_mode": "HTML",
		"link_preview_options": map[string]any{
			"is_disabled": true,
		},
	})
	if errors.Is(err, errBlocked) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	return false, nil
}

// SendChatAction shows the typing indicator.
func (c *BotAPIClient) SendChatAction(ctx context.Context, chatID int64, action string) error {
	if action == "" {
		action = "typing"
	}
	_, err := c.call(ctx, "sendChatAction", map[string]any{
		"chat_id": chatID,
		"action":  action,
	})
	return err
}

// CreateInviteLink issues a single-use invite link for a subscribers-only
// channel. Single-use keeps one link per student, so a leaked link cannot be
// shared broadly.
func (c *BotAPIClient) CreateInviteLink(ctx context.Context, chatID int64, name string) (string, error) {
	result, err := c.call(ctx, "createChatInviteLink", map[string]any{
		"chat_id":      chatID,
		"name":         name,
		"member_limit": 1,
	})
	if err != nil {
		return "", err
	}
	var decoded struct {
		InviteLink string `json:"invite_link"`
	}
	if err := json.Unmarshal(result, &decoded); err != nil {
		return "", apperrors.Upstream("telegram: decode invite link").WithCause(err)
	}
	if decoded.InviteLink == "" {
		return "", apperrors.Upstream("telegram: empty invite link")
	}
	return decoded.InviteLink, nil
}

// KickChatMember removes a student whose entitlement lapsed.
func (c *BotAPIClient) KickChatMember(ctx context.Context, chatID, telegramUserID int64) error {
	_, err := c.call(ctx, "banChatMember", map[string]any{
		"chat_id": chatID,
		"user_id": telegramUserID,
	})
	if err != nil {
		return err
	}
	// Immediately unban so the student can be re-invited after renewing.
	_, err = c.call(ctx, "unbanChatMember", map[string]any{
		"chat_id":        chatID,
		"user_id":        telegramUserID,
		"only_if_banned": true,
	})
	return err
}

// AnswerCallbackQuery acknowledges an inline button tap.
func (c *BotAPIClient) AnswerCallbackQuery(ctx context.Context, callbackQueryID, text string) error {
	payload := map[string]any{"callback_query_id": callbackQueryID}
	if text != "" {
		payload["text"] = text
	}
	_, err := c.call(ctx, "answerCallbackQuery", payload)
	return err
}

// SendPhoto sends the KHQR code image.
func (c *BotAPIClient) SendPhoto(ctx context.Context, chatID int64, photoURL, caption string) (bool, error) {
	payload := map[string]any{"chat_id": chatID, "photo": photoURL}
	if caption != "" {
		payload["caption"] = caption
		payload["parse_mode"] = "HTML"
	}
	_, err := c.call(ctx, "sendPhoto", payload)
	if errors.Is(err, errBlocked) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	return false, nil
}

// SetWebhook registers the webhook URL with the secret token. The migrate/cmd
// tooling calls it once per environment.
func (c *BotAPIClient) SetWebhook(ctx context.Context, webhookURL, secretToken string) error {
	_, err := c.call(ctx, "setWebhook", map[string]any{
		"url":                  webhookURL,
		"secret_token":         secretToken,
		"allowed_updates":      []string{"message", "callback_query"},
		"drop_pending_updates": false,
	})
	return err
}

// DeleteWebhook removes the webhook (used when switching to local polling).
func (c *BotAPIClient) DeleteWebhook(ctx context.Context) error {
	_, err := c.call(ctx, "deleteWebhook", map[string]any{"drop_pending_updates": false})
	return err
}

// GetMe validates the bot token at startup.
func (c *BotAPIClient) GetMe(ctx context.Context) (string, error) {
	result, err := c.call(ctx, "getMe", map[string]any{})
	if err != nil {
		return "", err
	}
	var decoded struct {
		Username string `json:"username"`
	}
	if err := json.Unmarshal(result, &decoded); err != nil {
		return "", apperrors.Upstream("telegram: decode getMe").WithCause(err)
	}
	return decoded.Username, nil
}
