package ai

import "time"

// Conversation channels mirror the conversations.channel check constraint.
const (
	ChannelTelegram = "telegram"
	ChannelWeb      = "web"
)

// Message roles mirror the messages.role check constraint.
const (
	RoleUser      = "user"
	RoleAssistant = "assistant"
	RoleSystem    = "system"
)

// LLM request status values mirror the llm_requests.status check constraint.
const (
	RequestSucceeded = "succeeded"
	RequestFailed    = "failed"
	RequestTimeout   = "timeout"
	RequestRefused   = "refused"
)

// Feedback ratings mirror the message_feedback.rating check constraint.
const (
	RatingUp   = "up"
	RatingDown = "down"
)

// LessonChunk is an embedded, retrievable piece of lesson content.
type LessonChunk struct {
	ID              int64     `gorm:"column:id;primaryKey;autoIncrement"`
	LessonID        int64     `gorm:"column:lesson_id;not null"`
	LessonSectionID *int64    `gorm:"column:lesson_section_id"`
	GradeID         int64     `gorm:"column:grade_id;not null"`
	SubjectID       int64     `gorm:"column:subject_id;not null"`
	ChunkIndex      int       `gorm:"column:chunk_index;not null"`
	TextKm          string    `gorm:"column:text_km;not null"`
	TokenCount      int       `gorm:"column:token_count;not null;default:0"`
	Embedding       []float32 `gorm:"column:embedding;type:vector(1536)"`
	EmbeddingModel  string    `gorm:"column:embedding_model;not null;default:''"`
	ContentHash     string    `gorm:"column:content_hash;not null"`
	CreatedAt       time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt       time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (LessonChunk) TableName() string { return "lesson_chunks" }

// Conversation groups a student's tutor session.
type Conversation struct {
	ID        int64     `gorm:"column:id;primaryKey;autoIncrement"`
	PublicID  string    `gorm:"column:public_id;not null;uniqueIndex"`
	UserID    int64     `gorm:"column:user_id;not null"`
	Channel   string    `gorm:"column:channel;not null"`
	GradeID   *int64    `gorm:"column:grade_id"`
	SubjectID *int64    `gorm:"column:subject_id"`
	Status    string    `gorm:"column:status;not null;default:open"`
	CreatedAt time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Conversation) TableName() string { return "conversations" }

// Message is one turn in a conversation.
type Message struct {
	ID             int64     `gorm:"column:id;primaryKey;autoIncrement"`
	ConversationID int64     `gorm:"column:conversation_id;not null"`
	Role           string    `gorm:"column:role;not null"`
	Content        string    `gorm:"column:content;not null"`
	CreatedAt      time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Message) TableName() string { return "messages" }

// LLMRequest records the cost, latency and status of every model call.
type LLMRequest struct {
	ID             int64     `gorm:"column:id;primaryKey;autoIncrement"`
	ConversationID *int64    `gorm:"column:conversation_id"`
	MessageID      *int64    `gorm:"column:message_id"`
	Provider       string    `gorm:"column:provider;not null"`
	Model          string    `gorm:"column:model;not null"`
	PromptVersion  string    `gorm:"column:prompt_version;not null"`
	InputTokens    int       `gorm:"column:input_tokens;not null;default:0"`
	OutputTokens   int       `gorm:"column:output_tokens;not null;default:0"`
	CostMicroUSD   int64     `gorm:"column:cost_micro_usd;not null;default:0"`
	LatencyMS      int       `gorm:"column:latency_ms;not null;default:0"`
	Status         string    `gorm:"column:status;not null"`
	Error          *string   `gorm:"column:error"`
	CreatedAt      time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (LLMRequest) TableName() string { return "llm_requests" }

// RetrievalLog records which chunks grounded an answer, for quality analysis.
type RetrievalLog struct {
	ID            int64     `gorm:"column:id;primaryKey;autoIncrement"`
	LLMRequestID  int64     `gorm:"column:llm_request_id;not null"`
	LessonChunkID int64     `gorm:"column:lesson_chunk_id;not null"`
	Score         float32   `gorm:"column:score;not null"`
	Rank          int       `gorm:"column:rank;not null"`
	CreatedAt     time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt     time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (RetrievalLog) TableName() string { return "retrieval_logs" }

// MessageFeedback is the student's thumbs up/down on an answer.
type MessageFeedback struct {
	ID        int64     `gorm:"column:id;primaryKey;autoIncrement"`
	MessageID int64     `gorm:"column:message_id;not null"`
	Rating    string    `gorm:"column:rating;not null"`
	Comment   *string   `gorm:"column:comment"`
	CreatedAt time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (MessageFeedback) TableName() string { return "message_feedback" }

// UsageCounter tracks quota consumption per user, key and period.
type UsageCounter struct {
	ID          int64     `gorm:"column:id;primaryKey;autoIncrement"`
	UserID      int64     `gorm:"column:user_id;not null"`
	Key         string    `gorm:"column:key;not null"`
	PeriodStart time.Time `gorm:"column:period_start;not null"`
	PeriodEnd   time.Time `gorm:"column:period_end;not null"`
	Used        int64     `gorm:"column:used;not null;default:0"`
	CreatedAt   time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt   time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (UsageCounter) TableName() string { return "usage_counters" }
