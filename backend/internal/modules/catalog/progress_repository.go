package catalog

import (
	"context"
	"errors"
	"fmt"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// PublishedLessonScopes lists published lessons with their chapter, subject and grade.
func (r *repository) PublishedLessonScopes(ctx context.Context, gradeID *int64) ([]LessonScope, error) {
	query := r.db.WithContext(ctx).Table("lessons l").
		Select("l.id AS lesson_id, l.chapter_id, cu.subject_id, cu.grade_id, l.title_km, l.number, TRUE AS published").
		Joins("JOIN chapters ch ON ch.id = l.chapter_id").
		Joins("JOIN curricula cu ON cu.id = ch.curriculum_id").
		Where("l.status = ?", StatusPublished)
	if gradeID != nil {
		query = query.Where("cu.grade_id = ?", *gradeID)
	}
	var scopes []LessonScope
	if err := query.Order("cu.subject_id, ch.sort_order, l.sort_order, l.number").Scan(&scopes).Error; err != nil {
		return nil, fmt.Errorf("catalog: list lesson scopes: %w", err)
	}
	return scopes, nil
}

func (r *repository) ListProgress(ctx context.Context, userID int64) ([]LessonProgress, error) {
	var rows []LessonProgress
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Find(&rows).Error; err != nil {
		return nil, fmt.Errorf("catalog: list progress: %w", err)
	}
	return rows, nil
}

func (r *repository) FindProgress(ctx context.Context, userID, lessonID int64) (*LessonProgress, error) {
	var row LessonProgress
	err := r.db.WithContext(ctx).Where("user_id = ? AND lesson_id = ?", userID, lessonID).Take(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("catalog: find progress: %w", err)
	}
	return &row, nil
}

// SaveProgress upserts on (user_id, lesson_id). A completion already stored is
// never cleared or moved, even when two requests race.
func (r *repository) SaveProgress(ctx context.Context, row *LessonProgress) error {
	err := r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "user_id"}, {Name: "lesson_id"}},
		DoUpdates: clause.Set{
			{Column: clause.Column{Name: "last_opened_at"}, Value: gorm.Expr("EXCLUDED.last_opened_at")},
			{Column: clause.Column{Name: "completed_at"}, Value: gorm.Expr("COALESCE(lesson_progress.completed_at, EXCLUDED.completed_at)")},
			{Column: clause.Column{Name: "updated_at"}, Value: gorm.Expr("now()")},
		},
	}).Omit("id", "created_at", "updated_at").Create(row).Error
	if err != nil {
		return fmt.Errorf("catalog: save progress: %w", err)
	}
	return nil
}

// NewProgressRepository builds the GORM progress repository.
func NewProgressRepository(db *gorm.DB) ProgressRepository { return &repository{db: db} }
