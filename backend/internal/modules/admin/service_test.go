package admin

import (
	"context"
	"testing"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
	"github.com/Jame2026/ScholarBot/internal/modules/identity"
	"github.com/Jame2026/ScholarBot/internal/modules/payments"
)

type fakeRepo struct {
	Repository
	logs []AuditLog
}

func (f *fakeRepo) CreateLog(_ context.Context, entry *AuditLog) error {
	f.logs = append(f.logs, *entry)
	return nil
}

type fakePayments struct {
	PaymentAdmin
	refunds int
}

func (f *fakePayments) AdminRefund(context.Context, string, int64, string) (*payments.Refund, error) {
	f.refunds++
	return &payments.Refund{ID: 1}, nil
}

type fakeBilling struct {
	BillingAdmin
	calls int
}

func (f *fakeBilling) AdminActivate(context.Context, string, string) error { f.calls++; return nil }
func (f *fakeBilling) CancelByStaff(context.Context, string, string) error { f.calls++; return nil }

type fakeCatalog struct {
	CatalogAdmin
	calls int
}

func (f *fakeCatalog) SetPublished(context.Context, int64, bool, string) error {
	f.calls++
	return nil
}

type fakeUsers struct {
	UserAdmin
	calls  int
	change identity.RoleChange
}

func (f *fakeUsers) GetByPublicID(_ context.Context, publicID string) (*identity.User, error) {
	return &identity.User{ID: 42, PublicID: publicID}, nil
}

func (f *fakeUsers) SetStatus(context.Context, int64, string) error { f.calls++; return nil }

func (f *fakeUsers) GrantRole(_ context.Context, by identity.Actor, _ int64, _ string) (identity.RoleChange, error) {
	if err := by.Permissions.Require(authz.RoleAssign); err != nil {
		return identity.RoleChange{}, err
	}
	f.calls++
	return f.change, nil
}

func (f *fakeUsers) RevokeRole(_ context.Context, by identity.Actor, _ int64, _ string) (identity.RoleChange, error) {
	if err := by.Permissions.Require(authz.RoleAssign); err != nil {
		return identity.RoleChange{}, err
	}
	f.calls++
	return f.change, nil
}

type fixture struct {
	svc      Service
	repo     *fakeRepo
	payments *fakePayments
	billing  *fakeBilling
	catalog  *fakeCatalog
	users    *fakeUsers
}

func newFixture() fixture {
	f := fixture{
		repo:     &fakeRepo{},
		payments: &fakePayments{},
		billing:  &fakeBilling{},
		catalog:  &fakeCatalog{},
		users:    &fakeUsers{change: identity.RoleChange{Before: []string{"student"}, After: []string{"student", "support"}}},
	}
	f.svc = NewService(f.repo, Collaborators{
		Users: f.users, Billing: f.billing, Payments: f.payments, Catalog: f.catalog,
	}, nil)
	return f
}

func (f fixture) calls() int {
	return f.payments.refunds + f.billing.calls + f.catalog.calls + f.users.calls
}

func staff(roles ...string) Actor {
	return Actor{UserID: 7, PublicID: "staff", Roles: roles, Permissions: authz.PermissionsFor(roles)}
}

const reason = "customer requested"

func TestSensitiveActionsAreDeniedWithoutPermission(t *testing.T) {
	ctx := context.Background()
	cases := map[string]struct {
		actor Actor
		run   func(Service, Actor) error
	}{
		"support cannot refund": {staff(authz.RoleSupport), func(s Service, a Actor) error {
			_, err := s.RefundOrder(ctx, a, "order", 100, reason)
			return err
		}},
		"support cannot grant a subscription": {staff(authz.RoleSupport), func(s Service, a Actor) error {
			return s.ActivateSubscription(ctx, a, "sub", reason)
		}},
		"content editor cannot cancel a subscription": {staff(authz.RoleContentEditor), func(s Service, a Actor) error {
			return s.CancelSubscription(ctx, a, "sub", reason)
		}},
		"support cannot publish a lesson": {staff(authz.RoleSupport), func(s Service, a Actor) error {
			return s.SetLessonStatus(ctx, a, 1, true, reason)
		}},
		"content editor cannot block a user": {staff(authz.RoleContentEditor), func(s Service, a Actor) error {
			return s.SetUserStatus(ctx, a, "user", identity.StatusBlocked, reason)
		}},
		"support cannot grant roles": {staff(authz.RoleSupport), func(s Service, a Actor) error {
			return s.GrantUserRole(ctx, a, "user", authz.RoleContentEditor, reason)
		}},
		"student cannot revoke roles": {staff(authz.RoleStudent), func(s Service, a Actor) error {
			return s.RevokeUserRole(ctx, a, "user", authz.RoleSupport, reason)
		}},
	}

	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			f := newFixture()

			err := tc.run(f.svc, tc.actor)

			if !apperrors.Is(err, apperrors.CodeForbidden) {
				t.Fatalf("want forbidden, got %v", err)
			}
			if f.calls() != 0 {
				t.Fatal("the owning service was called despite the denial")
			}
			if len(f.repo.logs) != 0 {
				t.Fatal("an audit row was written for a denied action")
			}
		})
	}
}

func TestAllowedSensitiveActionsWriteAudit(t *testing.T) {
	ctx := context.Background()
	cases := map[string]struct {
		actor  Actor
		action string
		run    func(Service, Actor) error
	}{
		"admin refunds": {staff(authz.RoleAdmin), ActionRefundIssued, func(s Service, a Actor) error {
			_, err := s.RefundOrder(ctx, a, "order", 100, reason)
			return err
		}},
		"admin grants a subscription": {staff(authz.RoleAdmin), ActionSubscriptionManual, func(s Service, a Actor) error {
			return s.ActivateSubscription(ctx, a, "sub", reason)
		}},
		"support cancels a subscription": {staff(authz.RoleSupport), ActionSubscriptionCancel, func(s Service, a Actor) error {
			return s.CancelSubscription(ctx, a, "sub", reason)
		}},
		"content editor unpublishes": {staff(authz.RoleContentEditor), ActionLessonUnpublished, func(s Service, a Actor) error {
			return s.SetLessonStatus(ctx, a, 1, false, reason)
		}},
		"support unblocks a user": {staff(authz.RoleSupport), ActionUserUnblocked, func(s Service, a Actor) error {
			return s.SetUserStatus(ctx, a, "user", identity.StatusActive, reason)
		}},
		"admin grants a role": {staff(authz.RoleAdmin), ActionUserRoleGranted, func(s Service, a Actor) error {
			return s.GrantUserRole(ctx, a, "user", authz.RoleSupport, reason)
		}},
		"owner revokes a role": {staff(authz.RoleOwner), ActionUserRoleRevoked, func(s Service, a Actor) error {
			return s.RevokeUserRole(ctx, a, "user", authz.RoleAdmin, reason)
		}},
	}

	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			f := newFixture()

			if err := tc.run(f.svc, tc.actor); err != nil {
				t.Fatal(err)
			}

			if len(f.repo.logs) != 1 || f.repo.logs[0].Action != tc.action {
				t.Fatalf("audit rows = %+v, want one %s", f.repo.logs, tc.action)
			}
			if f.repo.logs[0].ActorUserID == nil || *f.repo.logs[0].ActorUserID != tc.actor.UserID {
				t.Fatal("audit row does not record the acting staff member")
			}
		})
	}
}

func TestSensitiveActionsRequireReason(t *testing.T) {
	f := newFixture()

	err := f.svc.GrantUserRole(context.Background(), staff(authz.RoleOwner), "user", authz.RoleSupport, "")

	if !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("want validation error, got %v", err)
	}
	if f.calls() != 0 {
		t.Fatal("role granted without a reason")
	}
}

func TestRoleChangeAuditRecordsBeforeAndAfter(t *testing.T) {
	f := newFixture()

	if err := f.svc.GrantUserRole(context.Background(), staff(authz.RoleAdmin), "user", authz.RoleSupport, reason); err != nil {
		t.Fatal(err)
	}

	want := `{"after":["student","support"],"before":["student"],"reason":"customer requested","role":"support"}`
	if len(f.repo.logs) != 1 || f.repo.logs[0].Metadata != want {
		t.Fatalf("metadata = %+v, want %s", f.repo.logs, want)
	}
}

func TestRoleChangeThatChangesNothingIsNotAudited(t *testing.T) {
	f := newFixture()
	f.users.change = identity.RoleChange{Before: []string{"student"}, After: []string{"student"}}

	if err := f.svc.RevokeUserRole(context.Background(), staff(authz.RoleAdmin), "user", authz.RoleSupport, reason); err != nil {
		t.Fatal(err)
	}

	if len(f.repo.logs) != 0 {
		t.Fatalf("audit rows = %+v, want none", f.repo.logs)
	}
}
