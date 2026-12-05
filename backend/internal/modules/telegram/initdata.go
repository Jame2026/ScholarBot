package telegram

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
)

// maxInitDataAge bounds how old a Telegram initData payload may be. Telegram
// recommends rejecting anything older than a day; a tighter window limits replay.
const maxInitDataAge = 24 * time.Hour

// InitDataVerifier validates Telegram WebApp initData signatures.
//
// The algorithm is the one documented by Telegram: the data-check-string is
// every field except `hash`, sorted by key and joined with newlines; the secret
// key is HMAC-SHA256("WebAppData", bot_token); the hash is the hex HMAC-SHA256
// of the data-check-string under that secret.
//
// initDataUnsafe is never trusted: only a verified payload may create a session.
type InitDataVerifier struct {
	botToken string
	now      func() time.Time
}

// NewInitDataVerifier builds the verifier. An empty bot token makes every
// verification fail closed, which is the correct behaviour when the bot is not
// configured.
func NewInitDataVerifier(botToken string) *InitDataVerifier {
	return &InitDataVerifier{botToken: botToken, now: func() time.Time { return time.Now().UTC() }}
}

// VerifyInitData validates the signature and returns the trusted profile.
func (v *InitDataVerifier) VerifyInitData(initData string) (*identity.TelegramIdentity, error) {
	if strings.TrimSpace(v.botToken) == "" {
		return nil, apperrors.Unavailable("telegram login is not configured")
	}
	values, err := url.ParseQuery(initData)
	if err != nil {
		return nil, apperrors.Unauthorized("malformed telegram init data")
	}
	providedHash := values.Get("hash")
	if providedHash == "" {
		return nil, apperrors.Unauthorized("telegram init data is not signed")
	}

	// Build the data-check-string from every other field.
	keys := make([]string, 0, len(values))
	for key := range values {
		if key == "hash" {
			continue
		}
		keys = append(keys, key)
	}
	sort.Strings(keys)

	var builder strings.Builder
	for i, key := range keys {
		if i > 0 {
			builder.WriteByte('\n')
		}
		builder.WriteString(key)
		builder.WriteByte('=')
		builder.WriteString(values.Get(key))
	}
	dataCheckString := builder.String()

	secretMAC := hmac.New(sha256.New, []byte("WebAppData"))
	secretMAC.Write([]byte(v.botToken))
	secretKey := secretMAC.Sum(nil)

	hashMAC := hmac.New(sha256.New, secretKey)
	hashMAC.Write([]byte(dataCheckString))
	expected := hex.EncodeToString(hashMAC.Sum(nil))

	provided, err := hex.DecodeString(providedHash)
	if err != nil {
		return nil, apperrors.Unauthorized("malformed telegram signature")
	}
	expectedBytes, err := hex.DecodeString(expected)
	if err != nil || !hmac.Equal(provided, expectedBytes) {
		return nil, apperrors.Unauthorized("telegram signature verification failed")
	}

	// Reject stale payloads so a captured initData cannot be replayed forever.
	authDateRaw := values.Get("auth_date")
	authUnix, err := strconv.ParseInt(authDateRaw, 10, 64)
	if err != nil {
		return nil, apperrors.Unauthorized("telegram init data has no auth_date")
	}
	authTime := time.Unix(authUnix, 0).UTC()
	if v.now().Sub(authTime) > maxInitDataAge {
		return nil, apperrors.Unauthorized("telegram init data has expired")
	}

	userJSON := values.Get("user")
	if userJSON == "" {
		return nil, apperrors.Unauthorized("telegram init data has no user")
	}
	profile, err := decodeInitDataUser(userJSON)
	if err != nil {
		return nil, err
	}

	// The chat id for a private bot conversation equals the user id.
	return &identity.TelegramIdentity{
		TelegramUserID: profile.ID,
		Username:       profile.Username,
		FirstName:      profile.FirstName,
		LastName:       profile.LastName,
		ChatID:         profile.ID,
		LanguageCode:   profile.LanguageCode,
	}, nil
}

// initDataUser is the verified Telegram profile embedded in initData.
type initDataUser struct {
	ID           int64  `json:"id"`
	FirstName    string `json:"first_name"`
	LastName     string `json:"last_name"`
	Username     string `json:"username"`
	LanguageCode string `json:"language_code"`
}

// decodeInitDataUser parses the user field without allowing unknown fields to
// influence identity.
func decodeInitDataUser(raw string) (initDataUser, error) {
	var profile initDataUser
	decoder := json.NewDecoder(strings.NewReader(raw))
	if err := decoder.Decode(&profile); err != nil {
		return initDataUser{}, apperrors.Unauthorized("malformed telegram user in init data")
	}
	if profile.ID == 0 {
		return initDataUser{}, apperrors.Unauthorized("telegram user has no id")
	}
	return profile, nil
}

// ensure fmt is available for future error wrapping in this file.
var _ = fmt.Sprintf
