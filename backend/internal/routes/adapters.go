package routes

import (
	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
	"github.com/Jame2026/ScholarBot/internal/middleware"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/telegram"
)

// SessionAdapter bridges a token/session store to the middleware's interfaces. The
// middleware must not depend on the identity module directly, so the conversion
// happens here, at the edge of the HTTP layer.
type SessionAdapter struct {
	Store SessionStore
}

// SessionStore is the token/session resolver the adapter wraps.
type SessionStore interface {
	ParseToken(token string) (Actor, error)
	ResolveSession(rawToken string) (Actor, error)
}

// Actor is the caller as the store sees it.
type Actor struct {
	UserID      int64
	PublicID    string
	Roles       []string
	Permissions authz.Set
}

// ParseToken validates a bearer token.
func (a SessionAdapter) ParseToken(token string) (middleware.Actor, error) {
	actor, err := a.Store.ParseToken(token)
	if err != nil {
		return middleware.Actor{}, err
	}
	return middleware.Actor{UserID: actor.UserID, PublicID: actor.PublicID, Roles: actor.Roles, Permissions: actor.Permissions}, nil
}

// ResolveSession validates a cookie session.
func (a SessionAdapter) ResolveSession(rawToken string) (middleware.Actor, error) {
	actor, err := a.Store.ResolveSession(rawToken)
	if err != nil {
		return middleware.Actor{}, err
	}
	return middleware.Actor{UserID: actor.UserID, PublicID: actor.PublicID, Roles: actor.Roles, Permissions: actor.Permissions}, nil
}

// InitDataVerifier adapts the Telegram signature verifier to the auth
// controller's interface, so the controller does not import the telegram package.
type InitDataVerifier struct {
	Verifier *telegram.InitDataVerifier
}

// NewInitDataVerifier builds a verifier for the configured bot token.
func NewInitDataVerifier(botToken string) *InitDataVerifier {
	return &InitDataVerifier{Verifier: telegram.NewInitDataVerifier(botToken)}
}

// VerifyInitData validates Telegram WebApp initData and returns the profile.
func (v *InitDataVerifier) VerifyInitData(initData string) (*identity.TelegramIdentity, error) {
	return v.Verifier.VerifyInitData(initData)
}
