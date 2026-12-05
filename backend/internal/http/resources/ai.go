package resources

import (
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
)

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

// ToAnswerResource shapes an answer for the API.
func ToAnswerResource(answer *ai.Answer) AnswerResource {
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
		MessageID:      itoa(answer.MessageID),
		Content:        answer.Content,
		Sources:        sources,
		Quota: UsageResource{
			Key:       ai.QuotaKeyAIQuestions,
			Limit:     answer.Quota.Limit,
			Used:      answer.Quota.Used,
			Remaining: answer.Quota.Remaining,
		},
		Refused:  answer.Refused,
		Degraded: answer.Degraded,
	}
}

// ToUsageResource shapes a quota snapshot.
func ToUsageResource(usage ai.UsageSnapshot) UsageResource {
	return UsageResource{
		Key:       ai.QuotaKeyAIQuestions,
		Limit:     usage.Limit,
		Used:      usage.Used,
		Remaining: usage.Remaining,
	}
}

// ToMessageResources shapes conversation turns for the API.
func ToMessageResources(messages []ai.Message) []MessageResource {
	out := make([]MessageResource, 0, len(messages))
	for _, message := range messages {
		out = append(out, MessageResource{
			ID:        itoa(message.ID),
			Role:      message.Role,
			Content:   message.Content,
			CreatedAt: formatTime(message.CreatedAt),
		})
	}
	return out
}

// ToLLMRequestResources shapes the admin LLM log.
func ToLLMRequestResources(requests []ai.LLMRequest) []LLMRequestResource {
	out := make([]LLMRequestResource, 0, len(requests))
	for _, request := range requests {
		out = append(out, LLMRequestResource{
			ID:            itoa(request.ID),
			Provider:      request.Provider,
			Model:         request.Model,
			PromptVersion: request.PromptVersion,
			InputTokens:   request.InputTokens,
			OutputTokens:  request.OutputTokens,
			CostMicroUSD:  request.CostMicroUSD,
			LatencyMS:     request.LatencyMS,
			Status:        request.Status,
			Error:         request.Error,
			CreatedAt:     formatTime(request.CreatedAt),
		})
	}
	return out
}

// ToFeedbackResources shapes the admin feedback list.
func ToFeedbackResources(rows []ai.FeedbackRow) []FeedbackResource {
	out := make([]FeedbackResource, 0, len(rows))
	for _, row := range rows {
		out = append(out, FeedbackResource{
			ID:        itoa(row.Feedback.ID),
			MessageID: itoa(row.MessageID),
			Rating:    row.Feedback.Rating,
			Comment:   row.Feedback.Comment,
			Content:   row.Content,
			CreatedAt: formatTime(row.Feedback.CreatedAt),
		})
	}
	return out
}
