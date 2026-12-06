package identity

import (
	"context"
	"log/slog"
	"slices"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
)

// RoleRepository is the persistence boundary for user_roles. Expired grants are
// excluded by every read.
type RoleRepository interface {
	RolesOf(ctx context.Context, userID int64, now time.Time) ([]string, error)
	RolesOfUsers(ctx context.Context, userIDs []int64, now time.Time) (map[int64][]string, error)
	// Grant reports whether a row was added; granting a held role is a no-op.
	Grant(ctx context.Context, userID int64, role string, grantedBy *int64) (bool, error)
	// Revoke reports whether a row was removed. With keepOne it locks the role's
	// holders and refuses to remove the last one.
	Revoke(ctx context.Context, userID int64, role string, keepOne bool) (bool, error)
	CountHolders(ctx context.Context, role string, now time.Time) (int64, error)
	// CountStaff counts users holding any role besides the base role.
	CountStaff(ctx context.Context, baseRole string, now time.Time) (int64, error)
}

// RoleChange is a user's roles around a grant or revoke, for the audit row.
type RoleChange struct {
	Before []string
	After  []string
}

// Changed reports whether the grant or revoke altered anything.
func (c RoleChange) Changed() bool { return !slices.Equal(c.Before, c.After) }

// actorFor resolves the roles and permissions of an already loaded user.
func (s *service) actorFor(ctx context.Context, user *User) (*Actor, error) {
	roles, err := s.roles.RolesOf(ctx, user.ID, s.clock.Now())
	if err != nil {
		return nil, err
	}
	return &Actor{
		UserID:      user.ID,
		PublicID:    user.PublicID,
		Roles:       roles,
		Permissions: authz.PermissionsFor(roles),
		Locale:      user.Locale,
	}, nil
}

// checkAssign applies ROLES_PERMISSIONS.md §6: role:assign for any role, plus
// role:assign:admin for admin and owner.
func checkAssign(by Actor, role string) error {
	if !authz.IsSystemRole(role) {
		return apperrors.Validation("unknown role").WithDetail("role", role)
	}
	if err := by.Permissions.Require(authz.RoleAssign); err != nil {
		return err
	}
	if authz.IsPrivilegedRole(role) {
		return by.Permissions.Require(authz.RoleAssignAdmin)
	}
	return nil
}

// GrantRole gives userID a role on behalf of by.
func (s *service) GrantRole(ctx context.Context, by Actor, userID int64, role string) (RoleChange, error) {
	if err := checkAssign(by, role); err != nil {
		return RoleChange{}, err
	}
	grantedBy := by.UserID
	return s.changeRoles(ctx, userID, func() (bool, error) {
		return s.roles.Grant(ctx, userID, role, &grantedBy)
	})
}

// RevokeRole removes a role. The base role stays; the last holder of a
// must-keep role (owner) cannot be removed.
func (s *service) RevokeRole(ctx context.Context, by Actor, userID int64, role string) (RoleChange, error) {
	if err := checkAssign(by, role); err != nil {
		return RoleChange{}, err
	}
	if authz.IsBaseRole(role) {
		return RoleChange{}, apperrors.Validation("the base role cannot be revoked").WithDetail("role", role)
	}
	return s.changeRoles(ctx, userID, func() (bool, error) {
		return s.roles.Revoke(ctx, userID, role, authz.MustKeepOne(role))
	})
}

func (s *service) changeRoles(ctx context.Context, userID int64, change func() (bool, error)) (RoleChange, error) {
	if _, err := s.users.FindByID(ctx, userID); err != nil {
		return RoleChange{}, err
	}
	before, err := s.roles.RolesOf(ctx, userID, s.clock.Now())
	if err != nil {
		return RoleChange{}, err
	}
	changed, err := change()
	if err != nil || !changed {
		return RoleChange{Before: before, After: before}, err
	}
	after, err := s.roles.RolesOf(ctx, userID, s.clock.Now())
	if err != nil {
		return RoleChange{}, err
	}
	return RoleChange{Before: before, After: after}, nil
}

// RolesOf returns the roles a user currently holds.
func (s *service) RolesOf(ctx context.Context, userID int64) ([]string, error) {
	return s.roles.RolesOf(ctx, userID, s.clock.Now())
}

// RolesOfUsers returns current roles keyed by user id.
func (s *service) RolesOfUsers(ctx context.Context, userIDs []int64) (map[int64][]string, error) {
	return s.roles.RolesOfUsers(ctx, userIDs, s.clock.Now())
}

// CountByRole returns the number of users currently holding role.
func (s *service) CountByRole(ctx context.Context, role string) (int64, error) {
	return s.roles.CountHolders(ctx, role, s.clock.Now())
}

// CountStaff returns the number of users holding any staff role.
func (s *service) CountStaff(ctx context.Context) (int64, error) {
	return s.roles.CountStaff(ctx, authz.RoleStudent, s.clock.Now())
}

// BootstrapAdmin grants the owner role from a deployer-supplied token. An empty
// token disables the path entirely.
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
	if _, err := s.roles.Grant(ctx, user.ID, authz.RoleOwner, nil); err != nil {
		return err
	}
	s.log.WarnContext(ctx, "identity: granted owner via bootstrap token",
		slog.String("user_public_id", user.PublicID),
	)
	return nil
}
