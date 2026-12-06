package identity

import (
	"context"
	"net/mail"
	"regexp"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
)

// Credential is a user's email and/or phone with a bcrypt password hash.
type Credential struct {
	UserID       int64 `gorm:"primaryKey;autoIncrement:false"`
	Email        *string
	Phone        *string
	PasswordHash string
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

// TableName pins the GORM table.
func (Credential) TableName() string { return "user_credentials" }

// CredentialRepository stores login credentials.
type CredentialRepository interface {
	// FindByLogin looks up a normalized email or phone.
	FindByLogin(ctx context.Context, login Login) (*Credential, error)
	// Save inserts or replaces the credential of cred.UserID.
	Save(ctx context.Context, cred Credential) error
}

// Login is a normalized email or phone number; exactly one is set.
type Login struct {
	Email string
	Phone string
}

// ParseLogin reads what the user typed: an email, or a Cambodian phone number
// (0xx…, +855xx…, spaces or dashes allowed).
func ParseLogin(raw string) (Login, error) {
	raw = strings.TrimSpace(raw)
	if strings.Contains(raw, "@") {
		email, err := NormalizeEmail(raw)
		return Login{Email: email}, err
	}
	phone, err := NormalizePhone(raw)
	return Login{Phone: phone}, err
}

// NormalizeEmail lowercases and validates an email address.
func NormalizeEmail(raw string) (string, error) {
	email := strings.ToLower(strings.TrimSpace(raw))
	if addr, err := mail.ParseAddress(email); err != nil || addr.Address != email {
		return "", apperrors.Validation("invalid email").WithDetail("email", "must be a valid email address")
	}
	return email, nil
}

var phoneDigits = regexp.MustCompile(`^0[1-9][0-9]{7,8}$`)

// NormalizePhone turns a Cambodian number into its local form, e.g. 0882446786.
func NormalizePhone(raw string) (string, error) {
	digits := strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		if strings.ContainsRune(" -.()+", r) {
			return -1
		}
		return 'x'
	}, strings.TrimSpace(raw))
	if rest, ok := strings.CutPrefix(digits, "855"); ok {
		digits = "0" + rest
	}
	if !phoneDigits.MatchString(digits) {
		return "", apperrors.Validation("invalid phone number").WithDetail("phone", "must be a Cambodian phone number")
	}
	return digits, nil
}

// Account is what an operator provisions from the command line.
type Account struct {
	// UserPublicID attaches the login to an existing user; empty reuses the
	// user that already owns the email or phone, or creates one.
	UserPublicID string
	Email        string
	Phone        string
	Name         string
	Password     string
	// Role is granted on top of student; empty or student grants nothing more.
	Role string
}

// PasswordAuth is email-or-phone + password login. It authenticates only;
// what the session may do comes from the user's roles.
type PasswordAuth interface {
	Login(ctx context.Context, login, password string) (*Session, *User, error)
	Provision(ctx context.Context, account Account) (*User, error)
}

// MinPasswordLength is the shortest password accepted.
const MinPasswordLength = 8

// NewPasswordAuth wires password login on top of the identity service's sessions.
func NewPasswordAuth(creds CredentialRepository, users UserRepository, roles RoleRepository, sessions Service, ids idgen.Generator) PasswordAuth {
	return &passwordAuth{creds: creds, users: users, roles: roles, sessions: sessions, ids: ids, cost: 12}
}

type passwordAuth struct {
	creds    CredentialRepository
	users    UserRepository
	roles    RoleRepository
	sessions Service
	ids      idgen.Generator
	cost     int
}

var (
	dummyHashOnce sync.Once
	dummyHash     []byte
)

func invalidLogin() error { return apperrors.Unauthorized("invalid login or password") }

func (a *passwordAuth) Login(ctx context.Context, rawLogin, password string) (*Session, *User, error) {
	login, err := ParseLogin(rawLogin)
	if err != nil {
		return nil, nil, invalidLogin()
	}
	cred, err := a.creds.FindByLogin(ctx, login)
	if apperrors.Is(err, apperrors.CodeNotFound) {
		a.spendHashTime(password)
		return nil, nil, invalidLogin()
	}
	if err != nil {
		return nil, nil, err
	}
	if bcrypt.CompareHashAndPassword([]byte(cred.PasswordHash), []byte(password)) != nil {
		return nil, nil, invalidLogin()
	}

	user, err := a.users.FindByID(ctx, cred.UserID)
	if err != nil {
		return nil, nil, err
	}
	if user.Status != StatusActive {
		return nil, nil, apperrors.Forbidden("account is blocked")
	}
	session, err := a.sessions.IssueSession(ctx, user.ID, 0)
	if err != nil {
		return nil, nil, err
	}
	return session, user, nil
}

// spendHashTime makes an unknown login cost as much as a wrong password.
func (a *passwordAuth) spendHashTime(password string) {
	dummyHashOnce.Do(func() {
		dummyHash, _ = bcrypt.GenerateFromPassword([]byte("unused-password"), a.cost)
	})
	_ = bcrypt.CompareHashAndPassword(dummyHash, []byte(password))
}

func (a *passwordAuth) Provision(ctx context.Context, account Account) (*User, error) {
	cred, err := newCredential(account)
	if err != nil {
		return nil, err
	}
	if account.Role != "" && !authz.IsSystemRole(account.Role) {
		return nil, apperrors.Validation("unknown role").WithDetail("role", account.Role)
	}
	if len(account.Password) < MinPasswordLength {
		return nil, apperrors.Validation("password too short").
			WithDetail("password", "must be at least 8 characters")
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(account.Password), a.cost)
	if err != nil {
		return nil, err
	}
	cred.PasswordHash = string(hash)

	user, err := a.accountUser(ctx, account, cred)
	if err != nil {
		return nil, err
	}
	if account.Role != "" && !authz.IsBaseRole(account.Role) {
		if _, err := a.roles.Grant(ctx, user.ID, account.Role, nil); err != nil {
			return nil, err
		}
	}
	cred.UserID = user.ID
	if err := a.creds.Save(ctx, cred); err != nil {
		return nil, err
	}
	return user, nil
}

func newCredential(account Account) (Credential, error) {
	var cred Credential
	if strings.TrimSpace(account.Email) == "" && strings.TrimSpace(account.Phone) == "" {
		return cred, apperrors.Validation("email or phone is required")
	}
	if strings.TrimSpace(account.Email) != "" {
		email, err := NormalizeEmail(account.Email)
		if err != nil {
			return cred, err
		}
		cred.Email = &email
	}
	if strings.TrimSpace(account.Phone) != "" {
		phone, err := NormalizePhone(account.Phone)
		if err != nil {
			return cred, err
		}
		cred.Phone = &phone
	}
	return cred, nil
}

func (a *passwordAuth) accountUser(ctx context.Context, account Account, cred Credential) (*User, error) {
	if account.UserPublicID != "" {
		return a.users.FindByPublicID(ctx, account.UserPublicID)
	}
	for _, login := range cred.logins() {
		existing, err := a.creds.FindByLogin(ctx, login)
		if err == nil {
			return a.users.FindByID(ctx, existing.UserID)
		}
		if !apperrors.Is(err, apperrors.CodeNotFound) {
			return nil, err
		}
	}
	name := strings.TrimSpace(account.Name)
	if name == "" {
		name = cred.logins()[0].String()
	}
	user := &User{PublicID: a.ids.New(), DisplayName: name, Locale: LocaleKhmer, Status: StatusActive}
	if err := a.users.Create(ctx, user, authz.RoleStudent); err != nil {
		return nil, err
	}
	return user, nil
}

func (c Credential) logins() []Login {
	var out []Login
	if c.Email != nil {
		out = append(out, Login{Email: *c.Email})
	}
	if c.Phone != nil {
		out = append(out, Login{Phone: *c.Phone})
	}
	return out
}

func (l Login) String() string {
	if l.Email != "" {
		return l.Email
	}
	return l.Phone
}
