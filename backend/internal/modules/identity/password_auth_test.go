package identity

import (
	"context"
	"testing"

	"golang.org/x/crypto/bcrypt"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
)

type fakeCredentials struct {
	byUser map[int64]Credential
}

func (f *fakeCredentials) FindByLogin(_ context.Context, login Login) (*Credential, error) {
	for _, c := range f.byUser {
		if (login.Email != "" && c.Email != nil && *c.Email == login.Email) ||
			(login.Phone != "" && c.Phone != nil && *c.Phone == login.Phone) {
			return &c, nil
		}
	}
	return nil, apperrors.NotFound("credential not found")
}

func (f *fakeCredentials) Save(_ context.Context, cred Credential) error {
	if old, ok := f.byUser[cred.UserID]; ok {
		if cred.Email == nil {
			cred.Email = old.Email
		}
		if cred.Phone == nil {
			cred.Phone = old.Phone
		}
	}
	f.byUser[cred.UserID] = cred
	return nil
}

type passwordFixture struct {
	fixture
	auth  PasswordAuth
	creds *fakeCredentials
}

func newPasswordFixture() passwordFixture {
	f := newFixture()
	creds := &fakeCredentials{byUser: map[int64]Credential{}}
	auth := &passwordAuth{creds: creds, users: f.users, roles: f.roles, sessions: f.svc, ids: idgen.New(), cost: bcrypt.MinCost}
	return passwordFixture{fixture: f, auth: auth, creds: creds}
}

func (f passwordFixture) provision(t *testing.T, role string) *User {
	t.Helper()
	user, err := f.auth.Provision(context.Background(), Account{
		Email: "Owner@ScholarBot.app", Phone: "0882446786", Name: "Super Admin", Password: "admin123456", Role: role,
	})
	if err != nil {
		t.Fatal(err)
	}
	return user
}

func TestLoginWithEmailOrPhone(t *testing.T) {
	f := newPasswordFixture()
	owner := f.provision(t, authz.RoleOwner)

	for _, login := range []string{"0882446786", "+855 88 244 6786", "owner@scholarbot.app", " OWNER@scholarbot.app "} {
		t.Run(login, func(t *testing.T) {
			session, user, err := f.auth.Login(context.Background(), login, "admin123456")
			if err != nil {
				t.Fatal(err)
			}
			if user.ID != owner.ID || session.RawToken == "" {
				t.Fatalf("session = %+v, user = %+v", session, user)
			}
		})
	}
}

func TestSessionPermissionsComeFromRoles(t *testing.T) {
	f := newPasswordFixture()

	owner := f.provision(t, authz.RoleOwner)
	session, _, err := f.auth.Login(context.Background(), "0882446786", "admin123456")
	if err != nil {
		t.Fatal(err)
	}
	if session.Actor.UserID != owner.ID || !session.Actor.Permissions.Has(authz.RoleAssignAdmin) {
		t.Fatalf("owner session permissions = %v", session.Actor.Permissions.Codes())
	}

	if _, err := f.auth.Provision(context.Background(), Account{Email: "student@example.com", Password: "student-pass"}); err != nil {
		t.Fatal(err)
	}
	session, _, err = f.auth.Login(context.Background(), "student@example.com", "student-pass")
	if err != nil {
		t.Fatal(err)
	}
	if session.Actor.Permissions.Has(authz.DashboardRead) || !session.Actor.Permissions.Has(authz.TutorAsk) {
		t.Fatalf("student session permissions = %v", session.Actor.Permissions.Codes())
	}
}

func TestLoginRejectsBadCredentialsTheSameWay(t *testing.T) {
	f := newPasswordFixture()
	f.provision(t, authz.RoleAdmin)

	for name, tc := range map[string]struct{ login, password string }{
		"wrong password": {"0882446786", "wrong-password"},
		"unknown phone":  {"0123456789", "admin123456"},
		"unknown email":  {"nobody@example.com", "admin123456"},
		"neither":        {"admin", "admin123456"},
	} {
		t.Run(name, func(t *testing.T) {
			_, _, err := f.auth.Login(context.Background(), tc.login, tc.password)
			if !apperrors.Is(err, apperrors.CodeUnauthorized) || err.Error() != "unauthorized: invalid login or password" {
				t.Fatalf("want invalid login or password, got %v", err)
			}
		})
	}
}

func TestLoginRefusesBlockedAccounts(t *testing.T) {
	f := newPasswordFixture()
	user := f.provision(t, authz.RoleAdmin)
	user.Status = StatusBlocked

	_, _, err := f.auth.Login(context.Background(), "0882446786", "admin123456")

	if !apperrors.Is(err, apperrors.CodeForbidden) {
		t.Fatalf("want forbidden, got %v", err)
	}
}

func TestProvisionValidatesTheAccount(t *testing.T) {
	f := newPasswordFixture()

	for name, account := range map[string]Account{
		"no login":       {Password: "admin123456"},
		"short password": {Phone: "0882446786", Password: "short"},
		"unknown role":   {Phone: "0882446786", Password: "admin123456", Role: "superadmin"},
		"bad phone":      {Phone: "12", Password: "admin123456"},
		"bad email":      {Email: "not-an-email@", Password: "admin123456"},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := f.auth.Provision(context.Background(), account); !apperrors.Is(err, apperrors.CodeValidation) {
				t.Fatalf("want validation error, got %v", err)
			}
		})
	}
}

func TestProvisionAttachesToAnExistingUser(t *testing.T) {
	f := newPasswordFixture()
	existing := f.user(t, authz.RoleStudent)

	user, err := f.auth.Provision(context.Background(), Account{
		UserPublicID: existing.PublicID, Phone: "0882446786", Password: "admin123456", Role: authz.RoleOwner,
	})
	if err != nil {
		t.Fatal(err)
	}

	if user.ID != existing.ID || *f.creds.byUser[existing.ID].Phone != "0882446786" {
		t.Fatalf("credential not attached to user %d: %+v", existing.ID, f.creds.byUser)
	}
}

func TestProvisionAgainAddsEmailAndResetsPassword(t *testing.T) {
	f := newPasswordFixture()
	first, err := f.auth.Provision(context.Background(), Account{Phone: "0882446786", Password: "admin123456", Role: authz.RoleAdmin})
	if err != nil {
		t.Fatal(err)
	}

	again, err := f.auth.Provision(context.Background(), Account{
		Phone: "088 244 6786", Email: "admin@example.com", Password: "new-password-1",
	})
	if err != nil {
		t.Fatal(err)
	}
	if again.ID != first.ID {
		t.Fatalf("created a second user %d, want %d", again.ID, first.ID)
	}
	if _, _, err := f.auth.Login(context.Background(), "admin@example.com", "new-password-1"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := f.auth.Login(context.Background(), "0882446786", "new-password-1"); err != nil {
		t.Fatal(err)
	}
}
