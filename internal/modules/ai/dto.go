package ai

import "strconv"

const timestampLayout = "2006-01-02T15:04:05Z07:00"

// AnswerResource is the tutor answer returned to the web app and the bot.
type AnswerResource struct {
	ConversationID string           `json:"conversation_id"`
	MessageID      string           `json:"message_id"`
	Content        string           `json:"content"`
	Sources        []SourceResource `json:"sources"`
	Quota          UsageResource    `json:"quota"`
	Refused        bool             `json:"refused"`
	Degraded       bool             `json:"degraded"`
}

// SourceResource is one cited lesson.
type SourceResource struct {
	LessonID    string  `json:"lesson_id"`
	SectionID   *string `json:"section_id"`
	LessonTitle string  `json:"lesson_title"`
	Score       float32 `json:"score"`
}

// UsageResource reports the student's daily quota.
type UsageResource struct {
	Key       string `json:"key"`
	Limit     int64  `json:"limit"`
	Used      int64  `json:"used"`
	Remaining int64  `json:"remaining"`
}

// MessageResource is one conversation turn.
type MessageResource struct {
	ID        string  `json:"id"`
	Role      string  `json:"role"`
	Content   string  `json:"content"`
	Rating    *string `json:"rating,omitempty"`
	CreatedAt string  `json:"created_at"`
}

// AskRequest is the inbound tutor question.
type AskRequest struct {
	Question  string `json:"question" binding:"required"`
	GradeID   *int64 `json:"grade_id"`
	SubjectID *int64 `json:"subject_id"`
}

// FeedbackRequest is the thumbs up/down payload.
type FeedbackRequest struct {
	Rating  string `json:"rating" binding:"required"`
	Comment string `json:"comment"`
}

// StreamEvent is one server-sent event for the streaming tutor endpoint.
type StreamEvent struct {
	Type    string `json:"type"`
	Content string `json:"content,omitempty"`
	Data    any    `json:"data,omitempty"`
	Code    string `json:"code,omitempty"`
}

// Stream event types.
const (
	StreamEventDelta   = "delta"
	StreamEventSources = "sources"
	StreamEventQuota   = "quota"
	StreamEventDone    = "done"
	StreamEventError   = "error"
)

// ToAnswerResource shapes an Answer for the API.
func ToAnswerResource(answer *Answer) AnswerResource {
	if answer == nil {
		return AnswerResource{}
	}
	sources := make([]SourceResource, 0, len(answer.Sources))
	for _, source := range answer.Sources {
		sources = append(sources, SourceResource{
			LessonID:    source.LessonID,
			SectionID:   source.SectionID,
			LessonTitle: source.LessonTitle,
			Score:       source.Score,
		})
	}
	return AnswerResource{
		ConversationID: answer.ConversationID,
		MessageID:      strconv.FormatInt(answer.MessageID, 10),
		Content:        answer.Content,
		Sources:        sources,
		Quota: UsageResource{
			Key:       QuotaKeyAIQuestions,
			Limit:     answer.Quota.Limit,
			Used:      answer.Quota.Used,
			Remaining: answer.Quota.Remaining,
		},
		Refused:  answer.Refused,
		Degraded: answer.Degraded,
	}
}

// ToMessageResources shapes conversation turns for the API.
func ToMessageResources(messages []Message) []MessageResource {
	out := make([]MessageResource, 0, len(messages))
	for _, message := range messages {
		out = append(out, MessageResource{
			ID:        strconv.FormatInt(message.ID, 10),
			Role:      message.Role,
			Content:   message.Content,
			CreatedAt: message.CreatedAt.UTC().Format(timestampLayout),
		})
	}
	return out
}

// LLMRequestResource is the admin view of one model call.
type LLMRequestResource struct {
	ID            string  `json:"id"`
	Provider      string  `json:"provider"`
	Model         string  `json:"model"`
	PromptVersion string  `json:"prompt_version"`
	InputTokens   int     `json:"input_tokens"`
	OutputTokens  int     `json:"output_tokens"`
	CostMicroUSD  int64   `json:"cost_micro_usd"`
	LatencyMS     int     `json:"latency_ms"`
	Status        string  `json:"status"`
	Error         *string `json:"error"`
	CreatedAt     string  `json:"created_at"`
}

// FeedbackResource is the admin view of student feedback.
type FeedbackResource struct {
	ID        string  `json:"id"`
	MessageID string  `json:"message_id"`
	Rating    string  `json:"rating"`
	Comment   *string `json:"comment"`
	Content   string  `json:"content"`
	CreatedAt string  `json:"created_at"`
}

// ToLLMRequestResources shapes the admin LLM log.
func ToLLMRequestResources(requests []LLMRequest) []LLMRequestResource {
	out := make([]LLMRequestResource, 0, len(requests))
	for _, request := range requests {
		out = append(out, LLMRequestResource{
			ID:            strconv.FormatInt(request.ID, 10),
			Provider:      request.Provider,
			Model:         request.Model,
			PromptVersion: request.PromptVersion,
			InputTokens:   request.InputTokens,
			OutputTokens:  request.OutputTokens,
			CostMicroUSD:  request.CostMicroUSD,
			LatencyMS:     request.LatencyMS,
			Status:        request.Status,
			Error:         request.Error,
			CreatedAt:     request.CreatedAt.UTC().Format(timestampLayout),
		})
	}
	return out
}

// ToFeedbackResources shapes the admin feedback list.
func ToFeedbackResources(rows []FeedbackRow) []FeedbackResource {
	out := make([]FeedbackResource, 0, len(rows))
	for _, row := range rows {
		out = append(out, FeedbackResource{
			ID:        strconv.FormatInt(row.Feedback.ID, 10),
			MessageID: strconv.FormatInt(row.MessageID, 10),
			Rating:    row.Feedback.Rating,
			Comment:   row.Feedback.Comment,
			Content:   row.Content,
			CreatedAt: row.Feedback.CreatedAt.UTC().Format(timestampLayout),
		})
	}
	return out
}

