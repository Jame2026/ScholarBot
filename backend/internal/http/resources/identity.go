package resources

import (
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
)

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

// ToProfileResponse shapes a user for the API.
func ToProfileResponse(user *identity.User) ProfileResponse {
	if user == nil {
		return ProfileResponse{}
	}
	var gradeID *string
	if user.GradeID != nil {
		rendered := itoa(*user.GradeID)
		gradeID = &rendered
	}
	return ProfileResponse{
		PublicID:    user.PublicID,
		DisplayName: user.DisplayName,
		Role:        user.Role,
		GradeID:     gradeID,
		Locale:      user.Locale,
		Status:      user.Status,
		LastSeenAt:  formatTimePtr(user.LastSeenAt),
		CreatedAt:   formatTime(user.CreatedAt),
	}
}

// TelegramLinkResponse is the staff representation of a Telegram link.
type TelegramLinkResponse struct {
	Username     *string `json:"username"`
	ChatID       int64   `json:"chat_id"`
	LanguageCode string  `json:"language_code"`
	IsBlocked    bool    `json:"is_blocked"`
	LinkedAt     string  `json:"linked_at"`
}

// ToTelegramLinkResponse shapes a Telegram account for staff screens.
func ToTelegramLinkResponse(account *identity.TelegramAccount) TelegramLinkResponse {
	if account == nil {
		return TelegramLinkResponse{}
	}
	return TelegramLinkResponse{
		Username:     account.Username,
		ChatID:       account.ChatID,
		LanguageCode: account.LanguageCode,
		IsBlocked:    account.IsBlocked,
		LinkedAt:     formatTime(account.LinkedAt),
	}
}

// SessionResponse is returned after a successful login. The raw token is only
// ever sent over TLS and is held in memory by the client.
type SessionResponse struct {
	Token     string          `json:"token"`
	ExpiresAt string          `json:"expires_at"`
	User      ProfileResponse `json:"user"`
}

// ToSessionResponse shapes an issued session and its user.
func ToSessionResponse(session *identity.Session, user *identity.User) SessionResponse {
	if session == nil {
		return SessionResponse{}
	}
	return SessionResponse{
		Token:     session.RawToken,
		ExpiresAt: formatTime(session.ExpiresAt),
		User:      ToProfileResponse(user),
	}
}
