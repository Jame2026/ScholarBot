package identity

import (
	"context"
	"log/slog"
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
	// Grant is idempotent: granting a held role is a no-op.
	Grant(ctx context.Context, userID int64, role string, grantedBy *int64) error
	Revoke(ctx context.Context, userID int64, role string) error
	CountHolders(ctx context.Context, role string, now time.Time) (int64, error)
}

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
func (s *service) GrantRole(ctx context.Context, by Actor, userID int64, role string) error {
	if err := checkAssign(by, role); err != nil {
		return err
	}
	if _, err := s.users.FindByID(ctx, userID); err != nil {
		return err
	}
	grantedBy := by.UserID
	return s.roles.Grant(ctx, userID, role, &grantedBy)
}

// RevokeRole removes a role. The student role is the base role and stays; the
// last owner cannot be removed.
func (s *service) RevokeRole(ctx context.Context, by Actor, userID int64, role string) error {
	if err := checkAssign(by, role); err != nil {
		return err
	}
	if role == authz.RoleStudent {
		return apperrors.Validation("the student role cannot be revoked").WithDetail("role", role)
	}
	if role == authz.RoleOwner {
		owners, err := s.roles.CountHolders(ctx, authz.RoleOwner, s.clock.Now())
		if err != nil {
			return err
		}
		if owners <= 1 {
			return apperrors.Conflict("at least one owner must remain")
		}
	}
	if _, err := s.users.FindByID(ctx, userID); err != nil {
		return err
	}
	return s.roles.Revoke(ctx, userID, role)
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
	if err := s.roles.Grant(ctx, user.ID, authz.RoleOwner, nil); err != nil {
		return err
	}
	s.log.WarnContext(ctx, "identity: granted owner via bootstrap token",
		slog.String("user_public_id", user.PublicID),
	)
	return nil
}
