package identity

import (
	"context"
	"fmt"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// NewCredentialRepository builds the GORM-backed credential repository.
func NewCredentialRepository(db *gorm.DB) CredentialRepository { return &credentialRepository{db: db} }

type credentialRepository struct {
	db *gorm.DB
}

func (r *credentialRepository) FindByLogin(ctx context.Context, login Login) (*Credential, error) {
	query := r.db.WithContext(ctx)
	if login.Email != "" {
		query = query.Where("email = ?", login.Email)
	} else {
		query = query.Where("phone = ?", login.Phone)
	}
	var found []Credential
	if err := query.Limit(1).Find(&found).Error; err != nil {
		return nil, fmt.Errorf("identity: find credential: %w", err)
	}
	if len(found) == 0 {
		return nil, apperrors.NotFound("credential not found")
	}
	return &found[0], nil
}

func (r *credentialRepository) Save(ctx context.Context, cred Credential) error {
	err := r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "user_id"}},
		DoUpdates: clause.Assignments(map[string]any{
			"email":         gorm.Expr("COALESCE(EXCLUDED.email, user_credentials.email)"),
			"phone":         gorm.Expr("COALESCE(EXCLUDED.phone, user_credentials.phone)"),
			"password_hash": cred.PasswordHash,
			"updated_at":    gorm.Expr("now()"),
		}),
	}).Create(&cred).Error
	if err != nil {
		return fmt.Errorf("identity: save credential for user %d: %w", cred.UserID, err)
	}
	return nil
}
