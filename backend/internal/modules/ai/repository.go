package ai

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// Repository is the persistence boundary for the tutor.
type Repository interface {
	FindConversation(ctx context.Context, publicID string) (*Conversation, error)
	FindConversationByID(ctx context.Context, id int64) (*Conversation, error)
	FindOpenConversation(ctx context.Context, userID int64, channel string) (*Conversation, error)
	CreateConversation(ctx context.Context, conversation *Conversation) error
	TouchConversation(ctx context.Context, id int64, at time.Time) error

	CreateMessage(ctx context.Context, message *Message) error
	ListRecentMessages(ctx context.Context, conversationID int64, limit int) ([]Message, error)
	FindMessage(ctx context.Context, id int64) (*Message, error)

	CreateLLMRequest(ctx context.Context, request *LLMRequest) error
	FinishLLMRequest(ctx context.Context, request *LLMRequest) error
	CreateRetrievalLogs(ctx context.Context, logs []RetrievalLog) error

	UpsertFeedback(ctx context.Context, feedback *MessageFeedback) error
	FindFeedback(ctx context.Context, messageID int64) (*MessageFeedback, error)

	// Usage counters: increment is atomic so concurrent answers cannot exceed a
	// quota.
	IncrementUsage(ctx context.Context, userID int64, key string, periodStart, periodEnd time.Time) (int64, error)
	CurrentUsage(ctx context.Context, userID int64, key string, periodStart time.Time) (int64, error)

	UpsertChunks(ctx context.Context, chunks []LessonChunk) error
	DeleteChunksForLesson(ctx context.Context, lessonID int64) error
	SearchChunks(ctx context.Context, embedding []float32, filter RetrievalFilter) ([]RetrievalHit, error)

	ListLLMRequests(ctx context.Context, filter LLMRequestFilter) ([]LLMRequest, int64, error)
	ListFeedback(ctx context.Context, filter FeedbackFilter) ([]FeedbackRow, int64, error)
	Stats(ctx context.Context) (AIStats, error)
}

// LLMRequestFilter narrows the admin LLM log.
type LLMRequestFilter struct {
	Status  string
	Page    int
	PerPage int
}

// FeedbackFilter narrows the admin feedback list.
type FeedbackFilter struct {
	Rating  string
	Page    int
	PerPage int
}

// FeedbackRow joins feedback with the message it rates.
type FeedbackRow struct {
	Feedback  MessageFeedback `gorm:"embedded"`
	MessageID int64           `gorm:"column:message_id"`
	Content   string          `gorm:"column:content"`
}

// AIStats feeds the admin overview.
type AIStats struct {
	RequestsToday int64 `json:"requests_today"`
	FailedToday   int64 `json:"failed_today"`
	FeedbackUp    int64 `json:"feedback_up"`
	FeedbackDown  int64 `json:"feedback_down"`
}

// NewRepository builds the GORM-backed AI repository.
func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

type repository struct {
	db *gorm.DB
}

func (r *repository) FindConversation(ctx context.Context, publicID string) (*Conversation, error) {
	var conversation Conversation
	err := r.db.WithContext(ctx).Where("public_id = ?", publicID).Take(&conversation).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("conversation not found")
	}
	if err != nil {
		return nil, fmt.Errorf("ai: find conversation: %w", err)
	}
	return &conversation, nil
}

func (r *repository) FindConversationByID(ctx context.Context, id int64) (*Conversation, error) {
	var conversation Conversation
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&conversation).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("conversation not found")
	}
	if err != nil {
		return nil, fmt.Errorf("ai: find conversation by id: %w", err)
	}
	return &conversation, nil
}

func (r *repository) FindOpenConversation(ctx context.Context, userID int64, channel string) (*Conversation, error) {
	var conversation Conversation
	err := r.db.WithContext(ctx).
		Where("user_id = ? AND channel = ? AND status = ?", userID, channel, "open").
		Order("id DESC").Take(&conversation).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("conversation not found")
	}
	if err != nil {
		return nil, fmt.Errorf("ai: find open conversation: %w", err)
	}
	return &conversation, nil
}

func (r *repository) CreateConversation(ctx context.Context, conversation *Conversation) error {
	if err := r.db.WithContext(ctx).Create(conversation).Error; err != nil {
		return fmt.Errorf("ai: create conversation: %w", err)
	}
	return nil
}

func (r *repository) TouchConversation(ctx context.Context, id int64, at time.Time) error {
	err := r.db.WithContext(ctx).Model(&Conversation{}).Where("id = ?", id).
		Updates(map[string]any{"updated_at": at}).Error
	if err != nil {
		return fmt.Errorf("ai: touch conversation %d: %w", id, err)
	}
	return nil
}

func (r *repository) CreateMessage(ctx context.Context, message *Message) error {
	if err := r.db.WithContext(ctx).Create(message).Error; err != nil {
		return fmt.Errorf("ai: create message: %w", err)
	}
	return nil
}

func (r *repository) ListRecentMessages(ctx context.Context, conversationID int64, limit int) ([]Message, error) {
	if limit <= 0 {
		limit = 10
	}
	var messages []Message
	err := r.db.WithContext(ctx).Where("conversation_id = ?", conversationID).
		Order("id DESC").Limit(limit).Find(&messages).Error
	if err != nil {
		return nil, fmt.Errorf("ai: list messages: %w", err)
	}
	// The prompt needs chronological order.
	for i, j := 0, len(messages)-1; i < j; i, j = i+1, j-1 {
		messages[i], messages[j] = messages[j], messages[i]
	}
	return messages, nil
}

func (r *repository) FindMessage(ctx context.Context, id int64) (*Message, error) {
	var message Message
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&message).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("message not found")
	}
	if err != nil {
		return nil, fmt.Errorf("ai: find message: %w", err)
	}
	return &message, nil
}

func (r *repository) CreateLLMRequest(ctx context.Context, request *LLMRequest) error {
	if err := r.db.WithContext(ctx).Create(request).Error; err != nil {
		return fmt.Errorf("ai: create llm request: %w", err)
	}
	return nil
}

func (r *repository) FinishLLMRequest(ctx context.Context, request *LLMRequest) error {
	err := r.db.WithContext(ctx).Model(&LLMRequest{}).Where("id = ?", request.ID).
		Updates(map[string]any{
			"status":         request.Status,
			"input_tokens":   request.InputTokens,
			"output_tokens":  request.OutputTokens,
			"cost_micro_usd": request.CostMicroUSD,
			"latency_ms":     request.LatencyMS,
			"error":          request.Error,
			"updated_at":     gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("ai: finish llm request %d: %w", request.ID, err)
	}
	return nil
}

func (r *repository) CreateRetrievalLogs(ctx context.Context, logs []RetrievalLog) error {
	if len(logs) == 0 {
		return nil
	}
	if err := r.db.WithContext(ctx).Create(&logs).Error; err != nil {
		return fmt.Errorf("ai: create retrieval logs: %w", err)
	}
	return nil
}

func (r *repository) UpsertFeedback(ctx context.Context, feedback *MessageFeedback) error {
	// message_feedback has UNIQUE(message_id): a student may change their mind, so
	// the latest rating replaces the previous one instead of failing.
	err := r.db.WithContext(ctx).Exec(`
		INSERT INTO message_feedback (message_id, rating, comment, created_at, updated_at)
		VALUES (?, ?, ?, now(), now())
		ON CONFLICT (message_id)
		DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = now()`,
		feedback.MessageID, feedback.Rating, feedback.Comment).Error
	if err != nil {
		return fmt.Errorf("ai: upsert feedback: %w", err)
	}
	return nil
}

func (r *repository) FindFeedback(ctx context.Context, messageID int64) (*MessageFeedback, error) {
	var feedback MessageFeedback
	err := r.db.WithContext(ctx).Where("message_id = ?", messageID).Take(&feedback).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("feedback not found")
	}
	if err != nil {
		return nil, fmt.Errorf("ai: find feedback: %w", err)
	}
	return &feedback, nil
}

func (r *repository) IncrementUsage(ctx context.Context, userID int64, key string, periodStart, periodEnd time.Time) (int64, error) {
	result := r.db.WithContext(ctx).Exec(`
		INSERT INTO usage_counters (user_id, key, period_start, period_end, used, created_at, updated_at)
		VALUES (?, ?, ?, ?, 1, now(), now())
		ON CONFLICT (user_id, key, period_start)
		DO UPDATE SET used = usage_counters.used + 1, updated_at = now()
		RETURNING used`, userID, key, periodStart, periodEnd)
	if result.Error != nil {
		return 0, fmt.Errorf("ai: increment usage: %w", result.Error)
	}
	var used int64
	if err := r.db.WithContext(ctx).Raw(`
		SELECT used FROM usage_counters WHERE user_id = ? AND key = ? AND period_start = ?`,
		userID, key, periodStart).Scan(&used).Error; err != nil {
		return 0, fmt.Errorf("ai: read usage after increment: %w", err)
	}
	return used, nil
}

func (r *repository) CurrentUsage(ctx context.Context, userID int64, key string, periodStart time.Time) (int64, error) {
	var used int64
	err := r.db.WithContext(ctx).Raw(`
		SELECT COALESCE(used, 0) FROM usage_counters
		WHERE user_id = ? AND key = ? AND period_start = ?`, userID, key, periodStart).Scan(&used).Error
	if err != nil {
		return 0, fmt.Errorf("ai: read usage: %w", err)
	}
	return used, nil
}

func (r *repository) UpsertChunks(ctx context.Context, chunks []LessonChunk) error {
	if len(chunks) == 0 {
		return nil
	}
	if err := r.db.WithContext(ctx).Create(&chunks).Error; err != nil {
		return fmt.Errorf("ai: upsert lesson chunks: %w", err)
	}
	return nil
}

func (r *repository) DeleteChunksForLesson(ctx context.Context, lessonID int64) error {
	if err := r.db.WithContext(ctx).Where("lesson_id = ?", lessonID).Delete(&LessonChunk{}).Error; err != nil {
		return fmt.Errorf("ai: delete lesson chunks: %w", err)
	}
	return nil
}

func (r *repository) SearchChunks(ctx context.Context, embedding []float32, filter RetrievalFilter) ([]RetrievalHit, error) {
	limit := filter.Limit
	if limit <= 0 {
		limit = 8
	}

	query := r.db.WithContext(ctx).Table("lesson_chunks lc").
		Select(`lc.id AS chunk_id, lc.lesson_id, lc.lesson_section_id AS section_id,
		        lc.text_km, l.title_km AS lesson_title,
		        1 - (lc.embedding <=> ?) AS score`, vectorLiteral(embedding)).
		Joins("JOIN lessons l ON l.id = lc.lesson_id").
		Where("l.status = ?", "published").
		Where("lc.embedding IS NOT NULL")

	if filter.GradeID != nil {
		query = query.Where("lc.grade_id = ?", *filter.GradeID)
	}
	if filter.SubjectID != nil {
		query = query.Where("lc.subject_id = ?", *filter.SubjectID)
	}
	if filter.MinScore > 0 {
		query = query.Where("1 - (lc.embedding <=> ?) >= ?", vectorLiteral(embedding), filter.MinScore)
	}

	var rows []struct {
		ChunkID     int64    `gorm:"column:chunk_id"`
		LessonID    int64    `gorm:"column:lesson_id"`
		SectionID   *int64   `gorm:"column:section_id"`
		TextKm      string   `gorm:"column:text_km"`
		LessonTitle string   `gorm:"column:lesson_title"`
		Score       *float32 `gorm:"column:score"`
	}
	err := query.Order(gorm.Expr("lc.embedding <=> ?", vectorLiteral(embedding))).
		Limit(limit).Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("ai: search lesson chunks: %w", err)
	}

	hits := make([]RetrievalHit, 0, len(rows))
	for i, row := range rows {
		score := float32(0)
		if row.Score != nil {
			score = *row.Score
		}
		hits = append(hits, RetrievalHit{
			ChunkID:     row.ChunkID,
			LessonID:    row.LessonID,
			SectionID:   row.SectionID,
			TextKm:      row.TextKm,
			LessonTitle: row.LessonTitle,
			Score:       score,
			Rank:        i + 1,
		})
	}
	return hits, nil
}

func (r *repository) ListLLMRequests(ctx context.Context, filter LLMRequestFilter) ([]LLMRequest, int64, error) {
	query := r.db.WithContext(ctx).Model(&LLMRequest{})
	if filter.Status != "" {
		query = query.Where("status = ?", filter.Status)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("ai: count llm requests: %w", err)
	}
	page, perPage := filter.Page, filter.PerPage
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 20
	}
	var requests []LLMRequest
	err := query.Order("id DESC").Offset((page - 1) * perPage).Limit(perPage).Find(&requests).Error
	if err != nil {
		return nil, 0, fmt.Errorf("ai: list llm requests: %w", err)
	}
	return requests, total, nil
}

func (r *repository) ListFeedback(ctx context.Context, filter FeedbackFilter) ([]FeedbackRow, int64, error) {
	query := r.db.WithContext(ctx).Model(&MessageFeedback{})
	if filter.Rating != "" {
		query = query.Where("rating = ?", filter.Rating)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("ai: count feedback: %w", err)
	}
	page, perPage := filter.Page, filter.PerPage
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 20
	}
	var rows []FeedbackRow
	err := r.db.WithContext(ctx).Table("message_feedback mf").
		Select("mf.*, m.id AS message_id, m.content AS content").
		Joins("JOIN messages m ON m.id = mf.message_id").
		Order("mf.id DESC").Offset((page - 1) * perPage).Limit(perPage).
		Scan(&rows).Error
	if err != nil {
		return nil, 0, fmt.Errorf("ai: list feedback: %w", err)
	}
	return rows, total, nil
}

func (r *repository) Stats(ctx context.Context) (AIStats, error) {
	// "Today" is evaluated in the database so every process agrees on the boundary and
	// the count matches the rows it describes. The dashboard reads a UTC day; the
	// presentation layer renders it in Asia/Phnom_Penh.
	var stats AIStats
	if err := r.db.WithContext(ctx).Model(&LLMRequest{}).
		Where("created_at >= date_trunc('day', now() at time zone 'utc')").
		Count(&stats.RequestsToday).Error; err != nil {
		return AIStats{}, fmt.Errorf("ai: count requests today: %w", err)
	}
	if err := r.db.WithContext(ctx).Model(&LLMRequest{}).
		Where("created_at >= date_trunc('day', now() at time zone 'utc') AND status <> ?", RequestSucceeded).
		Count(&stats.FailedToday).Error; err != nil {
		return AIStats{}, fmt.Errorf("ai: count failed requests today: %w", err)
	}
	if err := r.db.WithContext(ctx).Model(&MessageFeedback{}).Where("rating = ?", RatingUp).
		Count(&stats.FeedbackUp).Error; err != nil {
		return AIStats{}, fmt.Errorf("ai: count up feedback: %w", err)
	}
	if err := r.db.WithContext(ctx).Model(&MessageFeedback{}).Where("rating = ?", RatingDown).
		Count(&stats.FeedbackDown).Error; err != nil {
		return AIStats{}, fmt.Errorf("ai: count down feedback: %w", err)
	}
	return stats, nil
}

// vectorLiteral renders a []float32 as a pgvector input literal.
func vectorLiteral(vector []float32) string {
	if len(vector) == 0 {
		return "[]"
	}
	buf := make([]byte, 0, len(vector)*10)
	buf = append(buf, '[')
	for i, value := range vector {
		if i > 0 {
			buf = append(buf, ',')
		}
		buf = appendFloat(buf, value)
	}
	buf = append(buf, ']')
	return string(buf)
}

func appendFloat(buf []byte, value float32) []byte {
	// %g keeps the literal compact while preserving precision for pgvector.
	return append(buf, []byte(fmt.Sprintf("%g", value))...)
}
