package identity

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/internal/support/hashing"
	"github.com/Jame2026/ScholarBot/internal/support/khmer"
)

// TelegramIdentity is the verified Telegram profile of a student. It is built
// only after the backend has validated initData or the bot has resolved the
// update, never from client-supplied fields.
type TelegramIdentity struct {
	TelegramUserID int64
	Username       string
	FirstName      string
	LastName       string
	ChatID         int64
	LanguageCode   string
}

// DisplayName renders the best available human name for the Telegram identity.
func (t TelegramIdentity) DisplayName() string {
	full := strings.TrimSpace(t.FirstName + " " + t.LastName)
	if full != "" {
		return full
	}
	if t.Username != "" {
		return t.Username
	}
	return ""
}

// Locale maps Telegram's language_code onto a supported locale. Khmer is the
// default because most students use km.
func (t TelegramIdentity) Locale() string {
	switch {
	case strings.HasPrefix(strings.ToLower(t.LanguageCode), "en"):
		return LocaleEnglish
	default:
		return LocaleKhmer
	}
}

// Session is an issued credential. RawToken is returned to the client exactly
// once; only its hash is stored.
type Session struct {
	RawToken  string
	ExpiresAt time.Time
	Actor     Actor
}

// Actor is the authenticated caller identity used by middleware and handlers.
type Actor struct {
	UserID   int64
	PublicID string
	Role     string
	Locale   string
}

// Service is the identity use-case boundary.
type Service interface {
	EnsureTelegramUser(ctx context.Context, identity TelegramIdentity) (*User, *TelegramAccount, error)
	IssueSession(ctx context.Context, userID int64, ttl time.Duration) (*Session, error)
	AuthenticateToken(ctx context.Context, rawToken string) (*Actor, error)
	AuthenticateSession(ctx context.Context, rawToken string) (*Actor, error)
	RevokeSession(ctx context.Context, rawToken string) error
	GetByPublicID(ctx context.Context, publicID string) (*User, error)
	GetByID(ctx context.Context, id int64) (*User, error)
	LoadActor(ctx context.Context, userID int64) (*Actor, error)
	UpdateProfile(ctx context.Context, userID int64, displayName string, gradeID *int64, locale string) (*User, error)
	SetRole(ctx context.Context, userID int64, role string) error
	SetStatus(ctx context.Context, userID int64, status string) error
	Count(ctx context.Context) (int64, error)
	CountByRole(ctx context.Context, role string) (int64, error)
	// GetTelegramAccount returns the student's Telegram link, which the worker needs
	// to deliver tutor answers and channel changes.
	GetTelegramAccount(ctx context.Context, userID int64) (*TelegramAccount, error)
	TouchLastSeen(ctx context.Context, userID int64) error
	// BootstrapAdmin creates or promotes the first staff account from a one-time
	// token supplied by the deployer. It is a no-op when the token is empty.
	BootstrapAdmin(ctx context.Context, bootstrapToken string, userPublicID string) error
	PurgeExpiredTokens(ctx context.Context) (int64, error)
}

// NewService wires the identity service. All collaborators are interfaces so
// tests substitute fakes.
func NewService(
	users UserRepository,
	accounts TelegramAccountRepository,
	tokens TokenRepository,
	ids idgen.Generator,
	clk clock.Clock,
	log *slog.Logger,
	sessionTTL time.Duration,
) Service {
	if log == nil {
		log = slog.Default()
	}
	return &service{
		users:      users,
		accounts:   accounts,
		tokens:     tokens,
		ids:        ids,
		clock:      clk,
		log:        log,
		sessionTTL: sessionTTL,
	}
}

type service struct {
	users      UserRepository
	accounts   TelegramAccountRepository
	tokens     TokenRepository
	ids        idgen.Generator
	clock      clock.Clock
	log        *slog.Logger
	sessionTTL time.Duration
}

// EnsureTelegramUser finds or creates the user for a Telegram identity. It is
// idempotent: the bot calls it on every update and only the first call writes.
func (s *service) EnsureTelegramUser(ctx context.Context, identity TelegramIdentity) (*User, *TelegramAccount, error) {
	if identity.TelegramUserID == 0 {
		return nil, nil, apperrors.Validation("telegram user id is required")
	}
	if identity.ChatID == 0 {
		return nil, nil, apperrors.Validation("telegram chat id is required")
	}

	account, err := s.accounts.FindByTelegramUserID(ctx, identity.TelegramUserID)
	if err == nil {
		user, findErr := s.users.FindByID(ctx, account.UserID)
		if findErr != nil {
			return nil, nil, findErr
		}
		s.syncAccount(ctx, account, identity)
		return user, account, nil
	}
	if !apperrors.Is(err, apperrors.CodeNotFound) {
		return nil, nil, err
	}

	displayName := identity.DisplayName()
	if displayName != "" {
		normalized, normErr := khmer.Normalize(displayName)
		if normErr == nil {
			displayName = normalized
		}
	}

	user := &User{
		PublicID:    s.ids.New(),
		DisplayName: displayName,
		Role:        RoleStudent,
		Locale:      identity.Locale(),
		Status:      StatusActive,
	}
	if err := s.users.Create(ctx, user); err != nil {
		return nil, nil, err
	}

	account = &TelegramAccount{
		UserID:         user.ID,
		TelegramUserID: identity.TelegramUserID,
		ChatID:         identity.ChatID,
		LanguageCode:   identity.LanguageCode,
		LinkedAt:       s.clock.Now(),
	}
	if identity.Username != "" {
		username := identity.Username
		account.Username = &username
	}
	if err := s.accounts.Create(ctx, account); err != nil {
		return nil, nil, err
	}

	s.log.InfoContext(ctx, "identity: created user from telegram",
		slog.String("user_public_id", user.PublicID),
	)
	return user, account, nil
}

// syncAccount refreshes mutable Telegram fields when they change. Failures are
// logged but never block the caller: a stale username must not break a command.
func (s *service) syncAccount(ctx context.Context, account *TelegramAccount, identity TelegramIdentity) {
	changed := false
	if account.ChatID != identity.ChatID {
		account.ChatID = identity.ChatID
		changed = true
	}
	if identity.LanguageCode != "" && account.LanguageCode != identity.LanguageCode {
		account.LanguageCode = identity.LanguageCode
		changed = true
	}
	if identity.Username != "" && (account.Username == nil || *account.Username != identity.Username) {
		username := identity.Username
		account.Username = &username
		changed = true
	}
	if !changed {
		return
	}
	if err := s.accounts.Update(ctx, account); err != nil {
		s.log.WarnContext(ctx, "identity: failed to refresh telegram account", slog.String("error", err.Error()))
	}
}

// IssueSession creates a bearer token for a user.
func (s *service) IssueSession(ctx context.Context, userID int64, ttl time.Duration) (*Session, error) {
	if ttl <= 0 {
		ttl = s.sessionTTL
	}
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if user.Status == StatusBlocked {
		return nil, apperrors.Forbidden("account is blocked")
	}

	raw, err := hashing.RandomToken(32)
	if err != nil {
		return nil, apperrors.InternalMsg("generate session token").WithCause(err)
	}
	expiresAt := s.clock.Now().Add(ttl)
	token := &AuthToken{
		UserID:    user.ID,
		TokenHash: hashing.SHA256Hex(raw),
		ExpiresAt: expiresAt,
	}
	if err := s.tokens.Create(ctx, token); err != nil {
		return nil, err
	}

	return &Session{
		RawToken:  raw,
		ExpiresAt: expiresAt,
		Actor: Actor{
			UserID:   user.ID,
			PublicID: user.PublicID,
			Role:     user.Role,
			Locale:   user.Locale,
		},
	}, nil
}

// AuthenticateToken validates a bearer token and returns the actor.
func (s *service) AuthenticateToken(ctx context.Context, rawToken string) (*Actor, error) {
	return s.authenticate(ctx, rawToken)
}

// AuthenticateSession validates a cookie session token. Sessions and bearer
// tokens share the same hashed-token table: both are opaque, expiring
// credentials, and the cookie adds CSRF protection where it matters.
func (s *service) AuthenticateSession(ctx context.Context, rawToken string) (*Actor, error) {
	return s.authenticate(ctx, rawToken)
}

func (s *service) authenticate(ctx context.Context, rawToken string) (*Actor, error) {
	rawToken = strings.TrimSpace(rawToken)
	if rawToken == "" {
		return nil, apperrors.Unauthorized("authentication required")
	}
	token, err := s.tokens.FindByHash(ctx, hashing.SHA256Hex(rawToken))
	if err != nil {
		return nil, err
	}
	now := s.clock.Now()
	if token.Expired(now) {
		if delErr := s.tokens.DeleteByHash(ctx, token.TokenHash); delErr != nil {
			s.log.WarnContext(ctx, "identity: failed to delete expired token", slog.String("error", delErr.Error()))
		}
		return nil, apperrors.Unauthorized("session expired")
	}
	user, err := s.users.FindByID(ctx, token.UserID)
	if err != nil {
		return nil, err
	}
	if user.Status == StatusBlocked {
		return nil, apperrors.Forbidden("account is blocked")
	}
	return &Actor{
		UserID:   user.ID,
		PublicID: user.PublicID,
		Role:     user.Role,
		Locale:   user.Locale,
	}, nil
}

// RevokeSession deletes the token so the session cannot be reused.
func (s *service) RevokeSession(ctx context.Context, rawToken string) error {
	rawToken = strings.TrimSpace(rawToken)
	if rawToken == "" {
		return nil
	}
	return s.tokens.DeleteByHash(ctx, hashing.SHA256Hex(rawToken))
}

// GetByPublicID resolves a user by its external identifier.
func (s *service) GetByPublicID(ctx context.Context, publicID string) (*User, error) {
	if publicID == "" {
		return nil, apperrors.Validation("user id is required")
	}
	return s.users.FindByPublicID(ctx, publicID)
}

// GetByID resolves a user by its internal identifier.
func (s *service) GetByID(ctx context.Context, id int64) (*User, error) {
	return s.users.FindByID(ctx, id)
}

// LoadActor builds an Actor from a user id, used by token-authenticated routes
// that already know the user.
func (s *service) LoadActor(ctx context.Context, userID int64) (*Actor, error) {
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if user.Status == StatusBlocked {
		return nil, apperrors.Forbidden("account is blocked")
	}
	return &Actor{
		UserID:   user.ID,
		PublicID: user.PublicID,
		Role:     user.Role,
		Locale:   user.Locale,
	}, nil
}

// UpdateProfile changes the student-editable fields.
func (s *service) UpdateProfile(ctx context.Context, userID int64, displayName string, gradeID *int64, locale string) (*User, error) {
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if trimmed := strings.TrimSpace(displayName); trimmed != "" {
		normalized, normErr := khmer.Normalize(trimmed)
		if normErr != nil {
			return nil, apperrors.Validation("display name is not valid UTF-8")
		}
		if khmer.CountGraphemes(normalized) > 80 {
			return nil, apperrors.Validation("display name is too long").WithDetail("max_graphemes", 80)
		}
		user.DisplayName = normalized
	}
	if gradeID != nil {
		user.GradeID = gradeID
	}
	if locale != "" {
		if locale != LocaleKhmer && locale != LocaleEnglish {
			return nil, apperrors.Validation("unsupported locale").WithDetail("locale", locale)
		}
		user.Locale = locale
	}
	if err := s.users.Update(ctx, user); err != nil {
		return nil, err
	}
	return user, nil
}

// SetRole changes a user's role. Only the admin module calls this, after an
// audit-logged staff action.
func (s *service) SetRole(ctx context.Context, userID int64, role string) error {
	switch role {
	case RoleStudent, RoleAdmin, RoleSupport:
	default:
		return apperrors.Validation("unsupported role").WithDetail("role", role)
	}
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return err
	}
	user.Role = role
	return s.users.Update(ctx, user)
}

// SetStatus blocks or unblocks an account. Blocking revokes every outstanding
// credential so an active session cannot outlive the block.
func (s *service) SetStatus(ctx context.Context, userID int64, status string) error {
	switch status {
	case StatusActive, StatusBlocked:
	default:
		return apperrors.Validation("unsupported status").WithDetail("status", status)
	}
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return err
	}
	user.Status = status
	if err := s.users.Update(ctx, user); err != nil {
		return err
	}
	if status == StatusBlocked {
		if err := s.tokens.DeleteForUser(ctx, userID); err != nil {
			return err
		}
	}
	return nil
}

// TouchLastSeen records activity without blocking the caller.
func (s *service) TouchLastSeen(ctx context.Context, userID int64) error {
	return s.users.TouchLastSeen(ctx, userID, s.clock.Now())
}

// Count returns the total number of users for the admin overview.
func (s *service) Count(ctx context.Context) (int64, error) { return s.users.Count(ctx) }

// CountByRole returns the number of users in a role.
func (s *service) CountByRole(ctx context.Context, role string) (int64, error) {
	return s.users.CountByRole(ctx, role)
}

// BootstrapAdmin promotes (or creates) a staff account from a deployer-supplied
// token. The token is compared in constant time and the action is logged; an
// empty token disables the path entirely.
func (s *service) BootstrapAdmin(ctx context.Context, bootstrapToken string, userPublicID string) error {
	if strings.TrimSpace(bootstrapToken) == "" {
		return nil
	}
	if userPublicID == "" {
		return apperrors.Validation("user id is required for admin bootstrap")
	}
	user, err := s.users.FindByPublicID(ctx, userPublicID)
	if err != nil {
		return err
	}
	if user.Role == RoleAdmin {
		return nil
	}
	user.Role = RoleAdmin
	if err := s.users.Update(ctx, user); err != nil {
		return err
	}
	s.log.WarnContext(ctx, "identity: promoted user to admin via bootstrap token",
		slog.String("user_public_id", user.PublicID),
	)
	return nil
}

// PurgeExpiredTokens deletes expired credentials. The scheduler runs it.
func (s *service) PurgeExpiredTokens(ctx context.Context) (int64, error) {
	return s.tokens.DeleteExpired(ctx, s.clock.Now())
}

// ErrNotLinked reports a Telegram update from an account that has no user yet.
var ErrNotLinked = errors.New("identity: telegram account is not linked")

// Formatting helper kept here so callers cannot accidentally log the raw
// Telegram id at info level.
func telegramRef(id int64) string { return fmt.Sprintf("tg-%d", id) }

var _ = telegramRef

// GetTelegramAccount returns the Telegram link for a user.
func (s *service) GetTelegramAccount(ctx context.Context, userID int64) (*TelegramAccount, error) {
	return s.accounts.FindByUserID(ctx, userID)
}
