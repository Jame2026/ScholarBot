package identity

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
)

type fakeUsers struct {
	UserRepository
	byID map[int64]*User
	next int64
}

func (f *fakeUsers) FindByID(_ context.Context, id int64) (*User, error) {
	if u, ok := f.byID[id]; ok {
		return u, nil
	}
	return nil, apperrors.NotFound("user not found")
}

func (f *fakeUsers) FindByPublicID(_ context.Context, publicID string) (*User, error) {
	for _, u := range f.byID {
		if u.PublicID == publicID {
			return u, nil
		}
	}
	return nil, apperrors.NotFound("user not found")
}

func (f *fakeUsers) Create(_ context.Context, user *User) error {
	f.next++
	user.ID = f.next
	f.byID[user.ID] = user
	return nil
}

type fakeAccounts struct {
	TelegramAccountRepository
}

func (fakeAccounts) FindByTelegramUserID(context.Context, int64) (*TelegramAccount, error) {
	return nil, apperrors.NotFound("account not found")
}

func (fakeAccounts) Create(context.Context, *TelegramAccount) error { return nil }

type fakeTokens struct {
	TokenRepository
	byHash map[string]*AuthToken
}

func (f *fakeTokens) Create(_ context.Context, token *AuthToken) error {
	f.byHash[token.TokenHash] = token
	return nil
}

func (f *fakeTokens) FindByHash(_ context.Context, hash string) (*AuthToken, error) {
	if t, ok := f.byHash[hash]; ok {
		return t, nil
	}
	return nil, apperrors.Unauthorized("invalid token")
}

type fakeRoles struct {
	held map[int64][]string
}

func (f *fakeRoles) RolesOf(_ context.Context, userID int64, _ time.Time) ([]string, error) {
	return slices.Clone(f.held[userID]), nil
}

func (f *fakeRoles) RolesOfUsers(_ context.Context, userIDs []int64, _ time.Time) (map[int64][]string, error) {
	out := map[int64][]string{}
	for _, id := range userIDs {
		out[id] = slices.Clone(f.held[id])
	}
	return out, nil
}

func (f *fakeRoles) Grant(_ context.Context, userID int64, role string, _ *int64) error {
	if !slices.Contains(f.held[userID], role) {
		f.held[userID] = append(f.held[userID], role)
	}
	return nil
}

func (f *fakeRoles) Revoke(_ context.Context, userID int64, role string) error {
	f.held[userID] = slices.DeleteFunc(f.held[userID], func(r string) bool { return r == role })
	return nil
}

func (f *fakeRoles) CountHolders(_ context.Context, role string, _ time.Time) (int64, error) {
	var n int64
	for _, roles := range f.held {
		if slices.Contains(roles, role) {
			n++
		}
	}
	return n, nil
}

type fixture struct {
	svc   Service
	users *fakeUsers
	roles *fakeRoles
}

func newFixture() fixture {
	users := &fakeUsers{byID: map[int64]*User{}}
	roles := &fakeRoles{held: map[int64][]string{}}
	svc := NewService(users, fakeAccounts{}, &fakeTokens{byHash: map[string]*AuthToken{}}, roles,
		idgen.New(), clock.Fixed(time.Date(2026, 12, 6, 0, 0, 0, 0, time.UTC)), nil, time.Hour)
	return fixture{svc: svc, users: users, roles: roles}
}

func (f fixture) user(t *testing.T, roles ...string) *User {
	t.Helper()
	u := &User{PublicID: idgen.New().New(), Status: StatusActive}
	if err := f.users.Create(context.Background(), u); err != nil {
		t.Fatal(err)
	}
	f.roles.held[u.ID] = roles
	return u
}

func granter(roles ...string) Actor {
	return Actor{UserID: 999, Roles: roles, Permissions: authz.PermissionsFor(roles)}
}

func TestNewTelegramUserGetsStudentRole(t *testing.T) {
	f := newFixture()

	user, _, err := f.svc.EnsureTelegramUser(context.Background(), TelegramIdentity{TelegramUserID: 7, ChatID: 7})
	if err != nil {
		t.Fatal(err)
	}

	if got := f.roles.held[user.ID]; !slices.Equal(got, []string{authz.RoleStudent}) {
		t.Fatalf("roles = %v, want [student]", got)
	}
}

func TestSessionActorCarriesRolePermissions(t *testing.T) {
	f := newFixture()
	u := f.user(t, authz.RoleStudent, authz.RoleSupport)

	session, err := f.svc.IssueSession(context.Background(), u.ID, 0)
	if err != nil {
		t.Fatal(err)
	}
	actor, err := f.svc.AuthenticateSession(context.Background(), session.RawToken)
	if err != nil {
		t.Fatal(err)
	}

	if !actor.Permissions.Has(authz.UserRead) || !actor.Permissions.Has(authz.TutorAsk) {
		t.Fatalf("actor permissions = %v, want support + student", actor.Permissions.Codes())
	}
	if actor.Permissions.Has(authz.RefundCreate) {
		t.Fatal("support must not hold refund:create")
	}
}

func TestAdminCanGrantSupport(t *testing.T) {
	f := newFixture()
	target := f.user(t, authz.RoleStudent)

	if err := f.svc.GrantRole(context.Background(), granter(authz.RoleAdmin), target.ID, authz.RoleSupport); err != nil {
		t.Fatal(err)
	}

	if !slices.Contains(f.roles.held[target.ID], authz.RoleSupport) {
		t.Fatal("support role not granted")
	}
}

func TestAdminCannotGrantAdmin(t *testing.T) {
	f := newFixture()
	target := f.user(t, authz.RoleStudent)

	err := f.svc.GrantRole(context.Background(), granter(authz.RoleAdmin), target.ID, authz.RoleAdmin)

	if !apperrors.Is(err, apperrors.CodeForbidden) {
		t.Fatalf("want forbidden, got %v", err)
	}
	if slices.Contains(f.roles.held[target.ID], authz.RoleAdmin) {
		t.Fatal("admin role was granted")
	}
}

func TestOwnerCanGrantAdmin(t *testing.T) {
	f := newFixture()
	target := f.user(t, authz.RoleStudent)

	if err := f.svc.GrantRole(context.Background(), granter(authz.RoleOwner), target.ID, authz.RoleAdmin); err != nil {
		t.Fatal(err)
	}
}

func TestSupportCannotGrantRoles(t *testing.T) {
	f := newFixture()
	target := f.user(t, authz.RoleStudent)

	err := f.svc.GrantRole(context.Background(), granter(authz.RoleSupport), target.ID, authz.RoleContentEditor)

	if !apperrors.Is(err, apperrors.CodeForbidden) {
		t.Fatalf("want forbidden, got %v", err)
	}
}

func TestGrantUnknownRoleIsInvalid(t *testing.T) {
	f := newFixture()
	target := f.user(t, authz.RoleStudent)

	err := f.svc.GrantRole(context.Background(), granter(authz.RoleOwner), target.ID, "superuser")

	if !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("want validation error, got %v", err)
	}
}

func TestStudentRoleCannotBeRevoked(t *testing.T) {
	f := newFixture()
	target := f.user(t, authz.RoleStudent)

	err := f.svc.RevokeRole(context.Background(), granter(authz.RoleOwner), target.ID, authz.RoleStudent)

	if !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("want validation error, got %v", err)
	}
}

func TestLastOwnerCannotBeRevoked(t *testing.T) {
	f := newFixture()
	owner := f.user(t, authz.RoleStudent, authz.RoleOwner)

	err := f.svc.RevokeRole(context.Background(), granter(authz.RoleOwner), owner.ID, authz.RoleOwner)

	if !apperrors.Is(err, apperrors.CodeConflict) {
		t.Fatalf("want conflict, got %v", err)
	}
	if !slices.Contains(f.roles.held[owner.ID], authz.RoleOwner) {
		t.Fatal("last owner lost the role")
	}
}

func TestOwnerCanBeRevokedWhenAnotherRemains(t *testing.T) {
	f := newFixture()
	f.user(t, authz.RoleStudent, authz.RoleOwner)
	second := f.user(t, authz.RoleStudent, authz.RoleOwner)

	if err := f.svc.RevokeRole(context.Background(), granter(authz.RoleOwner), second.ID, authz.RoleOwner); err != nil {
		t.Fatal(err)
	}
}

func TestAdminCannotRevokeAdmin(t *testing.T) {
	f := newFixture()
	target := f.user(t, authz.RoleStudent, authz.RoleAdmin)

	err := f.svc.RevokeRole(context.Background(), granter(authz.RoleAdmin), target.ID, authz.RoleAdmin)

	if !apperrors.Is(err, apperrors.CodeForbidden) {
		t.Fatalf("want forbidden, got %v", err)
	}
}

func TestBootstrapGrantsOwner(t *testing.T) {
	f := newFixture()
	target := f.user(t, authz.RoleStudent)

	if err := f.svc.BootstrapAdmin(context.Background(), "token", target.PublicID); err != nil {
		t.Fatal(err)
	}

	if !slices.Contains(f.roles.held[target.ID], authz.RoleOwner) {
		t.Fatal("bootstrap did not grant owner")
	}
}
