package identity

import (
	"context"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// NewRoleRepository builds the GORM-backed role repository.
func NewRoleRepository(db *gorm.DB) RoleRepository { return &roleRepository{db: db} }

type roleRepository struct {
	db *gorm.DB
}

const activeGrant = "(ur.expires_at IS NULL OR ur.expires_at > ?)"

func (r *roleRepository) RolesOf(ctx context.Context, userID int64, now time.Time) ([]string, error) {
	var roles []string
	err := r.db.WithContext(ctx).Raw(`
		SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id
		WHERE ur.user_id = ? AND `+activeGrant+` ORDER BY r.code`, userID, now).
		Scan(&roles).Error
	if err != nil {
		return nil, fmt.Errorf("identity: roles of user %d: %w", userID, err)
	}
	return roles, nil
}

func (r *roleRepository) RolesOfUsers(ctx context.Context, userIDs []int64, now time.Time) (map[int64][]string, error) {
	out := make(map[int64][]string, len(userIDs))
	if len(userIDs) == 0 {
		return out, nil
	}
	var rows []struct {
		UserID int64
		Code   string
	}
	err := r.db.WithContext(ctx).Raw(`
		SELECT ur.user_id, r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id
		WHERE ur.user_id IN ? AND `+activeGrant+` ORDER BY ur.user_id, r.code`, userIDs, now).
		Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("identity: roles of users: %w", err)
	}
	for _, row := range rows {
		out[row.UserID] = append(out[row.UserID], row.Code)
	}
	return out, nil
}

func (r *roleRepository) Grant(ctx context.Context, userID int64, role string, grantedBy *int64) error {
	result := r.db.WithContext(ctx).Exec(`
		INSERT INTO user_roles (user_id, role_id, granted_by)
		SELECT ?, r.id, ? FROM roles r WHERE r.code = ?
		ON CONFLICT (user_id, role_id) DO NOTHING`, userID, grantedBy, role)
	if result.Error != nil {
		return fmt.Errorf("identity: grant %s to user %d: %w", role, userID, result.Error)
	}
	if result.RowsAffected == 0 {
		var exists bool
		if err := r.db.WithContext(ctx).Raw(`SELECT EXISTS (SELECT 1 FROM roles WHERE code = ?)`, role).Scan(&exists).Error; err != nil {
			return fmt.Errorf("identity: check role %s: %w", role, err)
		}
		if !exists {
			return apperrors.Validation("unknown role").WithDetail("role", role)
		}
	}
	return nil
}

func (r *roleRepository) Revoke(ctx context.Context, userID int64, role string) error {
	err := r.db.WithContext(ctx).Exec(`
		DELETE FROM user_roles ur USING roles r
		WHERE r.id = ur.role_id AND ur.user_id = ? AND r.code = ?`, userID, role).Error
	if err != nil {
		return fmt.Errorf("identity: revoke %s from user %d: %w", role, userID, err)
	}
	return nil
}

func (r *roleRepository) CountHolders(ctx context.Context, role string, now time.Time) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Raw(`
		SELECT count(*) FROM user_roles ur JOIN roles r ON r.id = ur.role_id
		WHERE r.code = ? AND `+activeGrant, role, now).
		Scan(&total).Error
	if err != nil {
		return 0, fmt.Errorf("identity: count %s holders: %w", role, err)
	}
	return total, nil
}
