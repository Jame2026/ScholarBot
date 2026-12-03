package telegram

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/Jame2026/ScholarBot/internal/support/khmer"
)

// Client is the Telegram Bot API boundary. The Bot API library and raw HTTP
// calls live only inside adapters/; the rest of the code sees this interface.
type Client interface {
	// SendMessage sends text to a chat. blocked reports a 403 from Telegram,
	// which means the student stopped the bot and sending must stop.
	SendMessage(ctx context.Context, chatID int64, html string) (blocked bool, err error)
	// SendChatAction shows the typing indicator while a tutor answer generates.
	SendChatAction(ctx context.Context, chatID int64, action string) error
	// CreateInviteLink issues a single-use invite link for a channel.
	CreateInviteLink(ctx context.Context, chatID int64, name string) (string, error)
	// KickChatMember removes a member from a channel.
	KickChatMember(ctx context.Context, chatID, telegramUserID int64) error
	// AnswerCallbackQuery acknowledges an inline button tap.
	AnswerCallbackQuery(ctx context.Context, callbackQueryID, text string) error
	// SendPhoto sends an image (used for the KHQR payment code).
	SendPhoto(ctx context.Context, chatID int64, photoURL, caption string) (blocked bool, err error)
}

// ChatActionTyping is the Telegram "typing" chat action.
const ChatActionTyping = "typing"

// UpdateKind classifies an inbound update for routing.
type UpdateKind string

const (
	UpdateKindMessage  UpdateKind = "message"
	UpdateKindCallback UpdateKind = "callback_query"
	UpdateKindOther    UpdateKind = "other"
)

// InboundMessage is the normalized form of a Telegram message.
type InboundMessage struct {
	UpdateID         int64
	Kind             UpdateKind
	TelegramUserID   int64
	ChatID           int64
	Username         string
	FirstName        string
	LastName         string
	LanguageCode     string
	Text             string
	// Command is the parsed bot command without the leading slash, e.g. "start".
	Command          string
	CommandArguments string
	// CallbackData is set for inline keyboard taps.
	CallbackData     string
	CallbackQueryID  string
}

// rawUpdate mirrors the subset of the Telegram update payload the bot needs.
// It is intentionally minimal: the adapter never exposes provider types past
// its boundary.
type rawUpdate struct {
	UpdateID      int64 `json:"update_id"`
	Message       *struct {
		MessageID int64 `json:"message_id"`
		From      *struct {
			ID           int64  `json:"id"`
			IsBot        bool   `json:"is_bot"`
			FirstName    string `json:"first_name"`
			LastName     string `json:"last_name"`
			Username     string `json:"username"`
			LanguageCode string `json:"language_code"`
		} `json:"from"`
		Chat *struct {
			ID int64 `json:"id"`
		} `json:"chat"`
		Text string `json:"text"`
	} `json:"message"`
	CallbackQuery *struct {
		ID   string `json:"id"`
		From *struct {
			ID           int64  `json:"id"`
			FirstName    string `json:"first_name"`
			LastName     string `json:"last_name"`
			Username     string `json:"username"`
			LanguageCode string `json:"language_code"`
		} `json:"from"`
		Message *struct {
			Chat *struct {
				ID int64 `json:"id"`
			} `json:"chat"`
		} `json:"message"`
		Data string `json:"data"`
	} `json:"callback_query"`
}

// ParseUpdate normalizes a raw Telegram webhook payload. It rejects payloads it
// cannot attribute to a chat so handlers never guess.
func ParseUpdate(body []byte) (InboundMessage, error) {
	var raw rawUpdate
	if err := json.Unmarshal(body, &raw); err != nil {
		return InboundMessage{}, fmt.Errorf("telegram: malformed update payload: %w", err)
	}
	if raw.UpdateID == 0 {
		return InboundMessage{}, fmt.Errorf("telegram: update has no update_id")
	}

	message := InboundMessage{UpdateID: raw.UpdateID}

	switch {
	case raw.Message != nil && raw.Message.From != nil && raw.Message.Chat != nil:
		if raw.Message.From.IsBot {
			return InboundMessage{}, fmt.Errorf("telegram: ignoring messages from bots")
		}
		message.Kind = UpdateKindMessage
		message.TelegramUserID = raw.Message.From.ID
		message.ChatID = raw.Message.Chat.ID
		message.Username = raw.Message.From.Username
		message.FirstName = raw.Message.From.FirstName
		message.LastName = raw.Message.From.LastName
		message.LanguageCode = raw.Message.From.LanguageCode
		message.Text = raw.Message.Text
		if command, args, ok := parseCommand(raw.Message.Text); ok {
			message.Command = command
			message.CommandArguments = args
		}

	case raw.CallbackQuery != nil && raw.CallbackQuery.From != nil:
		message.Kind = UpdateKindCallback
		message.TelegramUserID = raw.CallbackQuery.From.ID
		message.Username = raw.CallbackQuery.From.Username
		message.FirstName = raw.CallbackQuery.From.FirstName
		message.LastName = raw.CallbackQuery.From.LastName
		message.LanguageCode = raw.CallbackQuery.From.LanguageCode
		message.CallbackData = raw.CallbackQuery.Data
		message.CallbackQueryID = raw.CallbackQuery.ID
		if raw.CallbackQuery.Message != nil && raw.CallbackQuery.Message.Chat != nil {
			message.ChatID = raw.CallbackQuery.Message.Chat.ID
		}

	default:
		message.Kind = UpdateKindOther
	}
	return message, nil
}

// parseCommand extracts a leading bot command. Telegram commands may carry the
// bot username suffix ("/start@ScholarBot_bot"), which is stripped.
func parseCommand(text string) (command, arguments string, ok bool) {
	if len(text) == 0 || text[0] != '/' {
		return "", "", false
	}
	rest := text[1:]
	end := 0
	for end < len(rest) {
		ch := rest[end]
		if ch == ' ' || ch == '\n' || ch == '\t' {
			break
		}
		end++
	}
	command = rest[:end]
	for i := 0; i < len(command); i++ {
		if command[i] == '@' {
			command = command[:i]
			break
		}
	}
	// Telegram command names are lowercase ASCII.
	normalized := make([]byte, 0, len(command))
	for i := 0; i < len(command); i++ {
		ch := command[i]
		if ch >= 'A' && ch <= 'Z' {
			ch += 'a' - 'A'
		}
		if (ch >= 'a' && ch <= 'z') || ch == '_' || (ch >= '0' && ch <= '9') {
			normalized = append(normalized, ch)
		}
	}
	if len(normalized) == 0 {
		return "", "", false
	}
	if end < len(rest) {
		arguments = rest[end+1:]
	}
	return string(normalized), arguments, true
}

// VerifySecretToken checks the X-Telegram-Bot-Api-Secret-Token header in
// constant time, as required by CONVENTIONS.md §8.
func VerifySecretToken(headers http.Header, secret string) bool {
	if secret == "" {
		return false
	}
	provided := headers.Get("X-Telegram-Bot-Api-Secret-Token")
	if len(provided) != len(secret) {
		return false
	}
	var diff byte
	for i := 0; i < len(provided); i++ {
		diff |= provided[i] ^ secret[i]
	}
	return diff == 0
}

// Telegram counts message length in UTF-16 code units, not bytes: a Khmer
// character is three bytes but one code unit. Chunking on bytes would cut a
// Khmer message roughly three times earlier than necessary and could also split
// a multi-byte character.
func messageUnits(text string) int {
	units := 0
	for _, r := range text {
		if r > 0xFFFF {
			units += 2 // surrogate pair
			continue
		}
		units++
	}
	return units
}

// hardSplit divides text into pieces of at most limit message units, breaking
// only at a Khmer grapheme cluster boundary. It is the last-resort splitter for a
// single block of text that does not fit in one message.
func hardSplit(text string, limit int) []string {
	if limit < 1 {
		limit = 1
	}
	var pieces []string
	remaining := text
	for messageUnits(remaining) > limit {
		// Take a prefix of at most limit units, then trim back to a cluster edge.
		units := 0
		cut := len(remaining)
		for i, r := range remaining {
			step := 1
			if r > 0xFFFF {
				step = 2
			}
			if units+step > limit {
				cut = i
				break
			}
			units += step
		}
		if cut <= 0 {
			cut = len(remaining)
		}
		// Never end in the middle of a grapheme cluster: step back while the next
		// byte continues the current cluster (combining marks or the coeng sign).
		cut = safeClusterBoundary(remaining, cut)
		pieces = append(pieces, strings.TrimSpace(remaining[:cut]))
		remaining = remaining[cut:]
	}
	if trimmed := strings.TrimSpace(remaining); trimmed != "" {
		pieces = append(pieces, trimmed)
	}
	return pieces
}

// safeClusterBoundary moves cut back until slicing there cannot split a Khmer
// grapheme cluster. Combining marks and the coeng sign always continue the
// preceding cluster.
func safeClusterBoundary(text string, cut int) int {
	if cut <= 0 || cut >= len(text) {
		return cut
	}
	for cut > 0 {
		r, size := utf8.DecodeRuneInString(text[cut:])
		if r == utf8.RuneError && size <= 1 {
			cut--
			continue
		}
		if !continuesCluster(r) {
			return cut
		}
		cut -= size
	}
	return cut
}

// continuesCluster reports whether r extends the preceding grapheme cluster.
func continuesCluster(r rune) bool {
	switch {
	case r == khmer.CoengSign: // coeng joins a subscript consonant
		return true
	case r >= 0x17B4 && r <= 0x17D3: // Khmer vowels and signs
		return true
	case r >= 0x0300 && r <= 0x036F: // combining diacritical marks
		return true
	case r == 0x200B || r == 0x200C || r == 0x200D: // zero-width controls
		return true
	case r >= 0xFE00 && r <= 0xFE0F: // variation selectors
		return true
	default:
		return false
	}
}

// SplitMessage joins parts into messages that stay under Telegram's 4096-unit
// limit. A single part that is itself too long is split further, so a long answer
// can never be truncated mid-cluster and no part is ever silently dropped.
func SplitMessage(parts []string) []string {
	const limit = MaxMessageLength - 100 // safety margin for markup

	var out []string
	var current string

	flush := func() {
		if current != "" {
			out = append(out, current)
			current = ""
		}
	}

	for _, part := range parts {
		// First break any part that cannot fit in one message at all.
		pieces := []string{part}
		if messageUnits(part) > limit {
			pieces = hardSplit(part, limit)
		}
		for _, piece := range pieces {
			if piece == "" {
				continue
			}
			if current == "" {
				current = piece
				continue
			}
			if messageUnits(current)+messageUnits(piece)+1 > limit {
				flush()
				current = piece
				continue
			}
			current += "\n" + piece
		}
	}
	flush()
	return out
}

// Now is a small indirection so handlers can be tested without a clock.
var Now = func() time.Time { return time.Now().UTC() }
