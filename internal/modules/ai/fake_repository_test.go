package ai

import (
	"context"
	"sync"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// fakeRepository is a minimal in-memory Repository for the tutor tests.
type fakeRepository struct {
	mu            sync.Mutex
	conversations map[int64]*Conversation
	messages      map[int64]*Message
	requests      map[int64]*LLMRequest
	retrieval     []RetrievalLog
	feedback      map[int64]*MessageFeedback
	usage         map[string]int64
	nextID        int64
	stats         AIStats
}

func newFakeRepository() *fakeRepository {
	return &fakeRepository{
		conversations: map[int64]*Conversation{},
		messages:      map[int64]*Message{},
		requests:      map[int64]*LLMRequest{},
		feedback:      map[int64]*MessageFeedback{},
		usage:         map[string]int64{},
		nextID:        1,
	}
}

func (f *fakeRepository) FindConversation(_ context.Context, publicID string) (*Conversation, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, conversation := range f.conversations {
		if conversation.PublicID == publicID {
			cloned := *conversation
			return &cloned, nil
		}
	}
	return nil, apperrors.NotFound("conversation not found")
}

func (f *fakeRepository) FindConversationByID(_ context.Context, id int64) (*Conversation, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	conversation, ok := f.conversations[id]
	if !ok {
		return nil, apperrors.NotFound("conversation not found")
	}
	cloned := *conversation
	return &cloned, nil
}

func (f *fakeRepository) FindOpenConversation(_ context.Context, userID int64, channel string) (*Conversation, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, conversation := range f.conversations {
		if conversation.UserID == userID && conversation.Channel == channel && conversation.Status == "open" {
			cloned := *conversation
			return &cloned, nil
		}
	}
	return nil, apperrors.NotFound("conversation not found")
}

func (f *fakeRepository) CreateConversation(_ context.Context, conversation *Conversation) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	conversation.ID = f.nextID
	f.nextID++
	cloned := *conversation
	f.conversations[conversation.ID] = &cloned
	return nil
}

func (f *fakeRepository) TouchConversation(_ context.Context, id int64, _ time.Time) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if _, ok := f.conversations[id]; !ok {
		return apperrors.NotFound("conversation not found")
	}
	return nil
}

func (f *fakeRepository) CreateMessage(_ context.Context, message *Message) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	message.ID = f.nextID
	f.nextID++
	cloned := *message
	f.messages[message.ID] = &cloned
	return nil
}

func (f *fakeRepository) ListRecentMessages(_ context.Context, conversationID int64, limit int) ([]Message, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Message
	for _, message := range f.messages {
		if message.ConversationID == conversationID {
			out = append(out, *message)
		}
	}
	for i := 0; i < len(out); i++ {
		for j := i + 1; j < len(out); j++ {
			if out[j].ID < out[i].ID {
				out[i], out[j] = out[j], out[i]
			}
		}
	}
	if limit > 0 && len(out) > limit {
		out = out[len(out)-limit:]
	}
	return out, nil
}

func (f *fakeRepository) FindMessage(_ context.Context, id int64) (*Message, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	message, ok := f.messages[id]
	if !ok {
		return nil, apperrors.NotFound("message not found")
	}
	cloned := *message
	return &cloned, nil
}

func (f *fakeRepository) CreateLLMRequest(_ context.Context, request *LLMRequest) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	request.ID = f.nextID
	f.nextID++
	cloned := *request
	f.requests[request.ID] = &cloned
	return nil
}

func (f *fakeRepository) FinishLLMRequest(_ context.Context, request *LLMRequest) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	stored, ok := f.requests[request.ID]
	if !ok {
		return apperrors.NotFound("llm request not found")
	}
	stored.Status = request.Status
	stored.InputTokens = request.InputTokens
	stored.OutputTokens = request.OutputTokens
	stored.CostMicroUSD = request.CostMicroUSD
	stored.LatencyMS = request.LatencyMS
	stored.Error = request.Error
	return nil
}

func (f *fakeRepository) CreateRetrievalLogs(_ context.Context, logs []RetrievalLog) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.retrieval = append(f.retrieval, logs...)
	return nil
}

func (f *fakeRepository) UpsertFeedback(_ context.Context, feedback *MessageFeedback) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	feedback.ID = f.nextID
	f.nextID++
	cloned := *feedback
	f.feedback[feedback.MessageID] = &cloned
	return nil
}

func (f *fakeRepository) FindFeedback(_ context.Context, messageID int64) (*MessageFeedback, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	feedback, ok := f.feedback[messageID]
	if !ok {
		return nil, apperrors.NotFound("feedback not found")
	}
	cloned := *feedback
	return &cloned, nil
}

func (f *fakeRepository) IncrementUsage(_ context.Context, userID int64, key string, periodStart, _ time.Time) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	counterKey := usageKey(userID, key, periodStart)
	f.usage[counterKey]++
	return f.usage[counterKey], nil
}

func (f *fakeRepository) CurrentUsage(_ context.Context, userID int64, key string, periodStart time.Time) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.usage[usageKey(userID, key, periodStart)], nil
}

func (f *fakeRepository) UpsertChunks(context.Context, []LessonChunk) error { return nil }

func (f *fakeRepository) DeleteChunksForLesson(context.Context, int64) error { return nil }

func (f *fakeRepository) SearchChunks(context.Context, []float32, RetrievalFilter) ([]RetrievalHit, error) {
	return nil, nil
}

func (f *fakeRepository) ListLLMRequests(context.Context, LLMRequestFilter) ([]LLMRequest, int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]LLMRequest, 0, len(f.requests))
	for _, request := range f.requests {
		out = append(out, *request)
	}
	return out, int64(len(out)), nil
}

func (f *fakeRepository) ListFeedback(context.Context, FeedbackFilter) ([]FeedbackRow, int64, error) {
	return nil, 0, nil
}

func (f *fakeRepository) Stats(context.Context) (AIStats, error) { return f.stats, nil }

func (f *fakeRepository) WithTx(_ *gorm.DB) Repository { return f }

// requestStatuses returns the status of every recorded LLM request.
func (f *fakeRepository) requestStatuses() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]string, 0, len(f.requests))
	for _, request := range f.requests {
		out = append(out, request.Status)
	}
	return out
}

func usageKey(userID int64, key string, periodStart time.Time) string {
	return key + ":" + periodStart.Format(time.RFC3339) + ":" + formatIntTest(userID)
}

func formatIntTest(value int64) string {
	if value == 0 {
		return "0"
	}
	return string(rune('0' + value%10))
}

// fakeEntitlements resolves plan limits for the quota tests.
type fakeEntitlements struct {
	limit  int64
	hasKey bool
	err    error
}

func (f fakeEntitlements) LimitFor(context.Context, int64, string) (int64, bool, error) {
	if f.err != nil {
		return 0, false, f.err
	}
	return f.limit, f.hasKey, nil
}

func (f fakeEntitlements) CanFor(context.Context, int64, string) (bool, error) {
	return false, nil
}

// fakeRetriever returns a fixed set of lessons.
type fakeRetriever struct {
	hits []RetrievalHit
	err  error
}

func (r fakeRetriever) Search(context.Context, string, RetrievalFilter) ([]RetrievalHit, error) {
	if r.err != nil {
		return nil, r.err
	}
	return r.hits, nil
}

// classifierLLM answers the scope pre-check, then returns the configured answer.
type classifierLLM struct {
	verdict string
	answer  string
	// calls counts every Generate invocation so tests can assert that a quota
	// rejection never reached the model.
	calls       int
	mu          sync.Mutex
	generateErr error
}

func (l *classifierLLM) Provider() string { return "fake" }
func (l *classifierLLM) Model() string    { return "fake-tutor" }

func (l *classifierLLM) Generate(_ context.Context, in GenerateInput) (GenerateResult, error) {
	l.mu.Lock()
	l.calls++
	l.mu.Unlock()
	if l.generateErr != nil {
		return GenerateResult{}, l.generateErr
	}
	// The pre-check prompt is short and asks for a single-word verdict.
	if in.MaxTokens <= 16 {
		return GenerateResult{Text: l.verdict, InputTokens: 10, OutputTokens: 1}, nil
	}
	answer := l.answer
	if answer == "" {
		answer = "មេរៀននេះពន្យល់អំពីគីមីវិទ្យា។ សូមអានមេរៀនទី១។"
	}
	return GenerateResult{
		Text:         answer,
		InputTokens:  120,
		OutputTokens: 40,
		CostMicroUSD: 250,
		FinishReason: "stop",
	}, nil
}

func (l *classifierLLM) callCount() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.calls
}
