package identity

import "time"

// ProfileResponse is the API representation of a user. It never exposes the
// internal bigint id or Telegram identifiers.
type ProfileResponse struct {
	PublicID    string  `json:"public_id"`
	DisplayName string  `json:"display_name"`
	Role        string  `json:"role"`
	GradeID     *string `json:"grade_id"`
	Locale      string  `json:"locale"`
	Status      string  `json:"status"`
	LastSeenAt  *string `json:"last_seen_at"`
	CreatedAt   string  `json:"created_at"`
}

// ToProfileResponse shapes a User for the API.
func ToProfileResponse(user *User) ProfileResponse {
	if user == nil {
		return ProfileResponse{}
	}
	return ProfileResponse{
		PublicID:    user.PublicID,
		DisplayName: user.DisplayName,
		Role:        user.Role,
		Locale:      user.Locale,
		Status:      user.Status,
		LastSeenAt:  formatTimePtr(user.LastSeenAt),
		CreatedAt:   user.CreatedAt.UTC().Format(timestampLayout),
	}
}

// TelegramLinkResponse is the admin representation of a Telegram link.
type TelegramLinkResponse struct {
	Username     *string `json:"username"`
	ChatID       int64   `json:"chat_id"`
	LanguageCode string  `json:"language_code"`
	IsBlocked    bool    `json:"is_blocked"`
	LinkedAt     string  `json:"linked_at"`
}

// ToTelegramLinkResponse shapes a TelegramAccount for staff screens.
func ToTelegramLinkResponse(account *TelegramAccount) TelegramLinkResponse {
	if account == nil {
		return TelegramLinkResponse{}
	}
	return TelegramLinkResponse{
		Username:     account.Username,
		ChatID:       account.ChatID,
		LanguageCode: account.LanguageCode,
		IsBlocked:    account.IsBlocked,
		LinkedAt:     account.LinkedAt.UTC().Format(timestampLayout),
	}
}

// SessionResponse is returned after a successful login. The raw token is only
// ever sent over TLS and is held in memory by the client.
type SessionResponse struct {
	Token     string          `json:"token"`
	ExpiresAt string          `json:"expires_at"`
	User      ProfileResponse `json:"user"`
}

const timestampLayout = "2006-01-02T15:04:05Z07:00"

func formatTimePtr(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := t.UTC().Format(timestampLayout)
	return &s
}
