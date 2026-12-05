package ai

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/kernel/khmer"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/prompts"
)

// QuotaKeyAIQuestions is the usage counter key for the daily question limit.
const QuotaKeyAIQuestions = "ai_questions_per_day"

// EntitlementReader resolves plan entitlements without the AI module depending
// on billing internals.
type EntitlementReader interface {
	LimitFor(ctx context.Context, userID int64, key string) (limit int64, ok bool, err error)
	CanFor(ctx context.Context, userID int64, key string) (bool, error)
}

// AskInput is a student question.
type AskInput struct {
	UserID    int64
	Question  string
	Channel   string
	GradeID   *int64
	SubjectID *int64
}

// Answer is the tutor's response.
type Answer struct {
	ConversationID string
	MessageID      int64
	Content        string
	Sources        []Source
	Quota          UsageSnapshot
	Refused        bool
	Degraded       bool
}

// Source is a lesson the answer was grounded in.
type Source struct {
	LessonID    string  `json:"lesson_id"`
	SectionID   *string `json:"section_id"`
	LessonTitle string  `json:"lesson_title"`
	Score       float32 `json:"score"`
}

// UsageSnapshot reports remaining quota so the UI can show it.
type UsageSnapshot struct {
	Limit     int64 `json:"limit"`
	Used      int64 `json:"used"`
	Remaining int64 `json:"remaining"`
}

// Service is the tutor use-case boundary.
type Service interface {
	Ask(ctx context.Context, in AskInput) (*Answer, error)
	Usage(ctx context.Context, userID int64) (UsageSnapshot, error)
	SubmitFeedback(ctx context.Context, userID int64, messageID int64, rating, comment string) error
	Messages(ctx context.Context, conversationPublicID string, userID int64, limit int) ([]Message, error)
	Stats(ctx context.Context) (AIStats, error)
	ListRequests(ctx context.Context, filter LLMRequestFilter) ([]LLMRequest, int64, error)
	ListFeedback(ctx context.Context, filter FeedbackFilter) ([]FeedbackRow, int64, error)
	// EmbedLesson chunks a lesson and stores its vectors, replacing any previous
	// chunks. It is idempotent per lesson and returns the chunk count.
	EmbedLesson(ctx context.Context, lessonID int64) (int, error)
}

// Config carries the model tuning knobs.
type Config struct {
	MaxOutputTokens  int
	Temperature      float64
	MaxContextChunks int
	Timeout          time.Duration
	// PromptVersion is recorded on every request.
	PromptVersion string
}

// NewService wires the tutor service.
func NewService(
	repo Repository,
	llm LLMClient,
	embedder Embedder,
	retriever Retriever,
	lessons LessonSource,
	entitlements EntitlementReader,
	config Config,
	ids idgen.Generator,
	clk clock.Clock,
	log *slog.Logger,
) Service {
	if log == nil {
		log = slog.Default()
	}
	if config.MaxOutputTokens <= 0 {
		config.MaxOutputTokens = 1024
	}
	if config.MaxContextChunks <= 0 {
		config.MaxContextChunks = 8
	}
	if config.Timeout <= 0 {
		config.Timeout = 45 * time.Second
	}
	if config.PromptVersion == "" {
		config.PromptVersion = prompts.TutorAnswerV1
	}
	return &service{
		repo:         repo,
		llm:          llm,
		embedder:     embedder,
		retriever:    retriever,
		lessons:      lessons,
		entitlements: entitlements,
		config:       config,
		ids:          ids,
		clock:        clk,
		log:          log,
	}
}

type service struct {
	repo         Repository
	llm          LLMClient
	embedder     Embedder
	retriever    Retriever
	lessons      LessonSource
	entitlements EntitlementReader
	config       Config
	ids          idgen.Generator
	clock        clock.Clock
	log          *slog.Logger
}

// Ask answers a student question. Order matters and is mandated by
// ARCHITECTURE.md §10.1 and CONVENTIONS.md §9:
//
//	quota check → safety/scope → retrieval → prompt → generate → persist → usage
func (s *service) Ask(ctx context.Context, in AskInput) (*Answer, error) {
	question, err := s.validateQuestion(in.Question)
	if err != nil {
		return nil, err
	}
	if in.Channel == "" {
		in.Channel = ChannelWeb
	}

	// 1. Quota is checked BEFORE the model call.
	usage, err := s.Usage(ctx, in.UserID)
	if err != nil {
		return nil, err
	}
	if usage.Remaining <= 0 {
		return nil, apperrors.QuotaExceeded("you have reached today's question limit").
			WithDetail("key", QuotaKeyAIQuestions).
			WithDetail("limit", usage.Limit).
			WithDetail("used", usage.Used)
	}

	// 2. Scope and safety pre-check.
	verdict, err := s.preCheck(ctx, question)
	if err != nil {
		return nil, err
	}
	if verdict == verdictUnsafe || verdict == verdictOffTopic {
		refusal := refusalMessage(verdict)
		answer, persistErr := s.persistRefusal(ctx, in, question, refusal, verdict)
		if persistErr != nil {
			return nil, persistErr
		}
		return answer, nil
	}

	conversation, err := s.conversationFor(ctx, in)
	if err != nil {
		return nil, err
	}
	userMessage := &Message{ConversationID: conversation.ID, Role: RoleUser, Content: question}
	if err := s.repo.CreateMessage(ctx, userMessage); err != nil {
		return nil, err
	}

	// 3. Retrieval, filtered by the student's grade and subject.
	hits, err := s.retrieve(ctx, question, in)
	if err != nil {
		return nil, err
	}

	// 4. Prompt assembly from versioned templates.
	history, err := s.repo.ListRecentMessages(ctx, conversation.ID, 8)
	if err != nil {
		return nil, err
	}
	rendered, err := s.buildPrompt(question, history, hits, in)
	if err != nil {
		return nil, err
	}

	// 5. Generation with a bounded timeout, and cost/latency accounting recorded
	//    for every call.
	request := &LLMRequest{
		ConversationID: &conversation.ID,
		MessageID:      &userMessage.ID,
		Provider:       s.llm.Provider(),
		Model:          s.llm.Model(),
		PromptVersion:  s.config.PromptVersion,
		Status:         RequestSucceeded,
	}
	if err := s.repo.CreateLLMRequest(ctx, request); err != nil {
		return nil, err
	}

	genCtx, cancel := context.WithTimeout(ctx, s.config.Timeout)
	defer cancel()

	startedAt := s.clock.Now()
	generated, genErr := s.llm.Generate(genCtx, GenerateInput{
		SystemPrompt:  rendered.System,
		UserPrompt:    rendered.User,
		MaxTokens:     s.config.MaxOutputTokens,
		Temperature:   s.config.Temperature,
		StopSequences: nil,
	})
	latency := s.clock.Now().Sub(startedAt)

	request.LatencyMS = int(latency.Milliseconds())
	if genErr != nil {
		request.Status = RequestFailed
		message := genErr.Error()
		request.Error = &message
		if errors.Is(genErr, context.DeadlineExceeded) {
			request.Status = RequestTimeout
		}
		if finishErr := s.repo.FinishLLMRequest(ctx, request); finishErr != nil {
			s.log.ErrorContext(ctx, "ai: failed to record failed request", slog.String("error", finishErr.Error()))
		}
		return nil, apperrors.Upstream("the tutor is unavailable right now, please try again")
	}

	request.InputTokens = generated.InputTokens
	request.OutputTokens = generated.OutputTokens
	request.CostMicroUSD = generated.CostMicroUSD
	if err := s.repo.FinishLLMRequest(ctx, request); err != nil {
		s.log.WarnContext(ctx, "ai: failed to record request usage", slog.String("error", err.Error()))
	}

	// 6. Post-process: Khmer output validation and length trimming for Telegram.
	content := s.postProcess(generated.Text, question)

	assistantMessage := &Message{ConversationID: conversation.ID, Role: RoleAssistant, Content: content}
	if err := s.repo.CreateMessage(ctx, assistantMessage); err != nil {
		return nil, err
	}
	if err := s.recordRetrieval(ctx, request.ID, hits); err != nil {
		s.log.WarnContext(ctx, "ai: failed to record retrieval log", slog.String("error", err.Error()))
	}
	if err := s.repo.TouchConversation(ctx, conversation.ID, s.clock.Now()); err != nil {
		s.log.WarnContext(ctx, "ai: failed to touch conversation", slog.String("error", err.Error()))
	}

	// 7. Usage is recorded AFTER a successful call.
	used, err := s.incrementUsage(ctx, in.UserID)
	if err != nil {
		s.log.WarnContext(ctx, "ai: failed to increment usage", slog.String("error", err.Error()))
		used = usage.Used
	}

	return &Answer{
		ConversationID: conversation.PublicID,
		MessageID:      assistantMessage.ID,
		Content:        content,
		Sources:        toSources(hits),
		Quota:          s.snapshot(usage.Limit, used),
		Degraded:       len(hits) == 0,
	}, nil
}

// validateQuestion normalizes and bounds the student question.
func (s *service) validateQuestion(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if khmer.IsBlank(trimmed) {
		return "", apperrors.Validation("question must not be empty")
	}
	normalized, err := khmer.Normalize(trimmed)
	if err != nil {
		return "", apperrors.Validation("question contains invalid text")
	}
	if khmer.CountGraphemes(normalized) > 1000 {
		return "", apperrors.Validation("question is too long").WithDetail("max_graphemes", 1000)
	}
	return normalized, nil
}

// scopeVerdict is the classification of a student question.
type scopeVerdict string

const (
	verdictStudy    scopeVerdict = "STUDY"
	verdictOffTopic scopeVerdict = "OFFTOPIC"
	verdictUnsafe   scopeVerdict = "UNSAFE"
)

// preCheck classifies the question with the cheap model before spending a
// stronger model call. A classifier failure is treated as "study" so a provider
// hiccup cannot block a legitimate question; the answer prompt still enforces
// the content policy.
func (s *service) preCheck(ctx context.Context, question string) (scopeVerdict, error) {
	if s.llm == nil {
		return verdictStudy, nil
	}
	promptSet, err := prompts.Load()
	if err != nil {
		return verdictStudy, nil
	}
	scopePrompt, err := promptSet.Render(prompts.TutorScopeV1, map[string]string{"question": question})
	if err != nil {
		return verdictStudy, nil
	}

	classifierCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	result, err := s.llm.Generate(classifierCtx, GenerateInput{
		SystemPrompt: scopePrompt,
		UserPrompt:   question,
		MaxTokens:    16,
		Temperature:  0,
	})
	if err != nil {
		s.log.WarnContext(ctx, "ai: scope pre-check failed, continuing", slog.String("error", err.Error()))
		return verdictStudy, nil
	}

	switch scopeVerdict(strings.ToUpper(strings.TrimSpace(result.Text))) {
	case verdictUnsafe:
		return verdictUnsafe, nil
	case verdictOffTopic:
		return verdictOffTopic, nil
	default:
		return verdictStudy, nil
	}
}

// refusalMessage returns the polite Khmer refusal for a refused question.
func refusalMessage(verdict scopeVerdict) string {
	if verdict == verdictUnsafe {
		return "សូមអភ័យទោស ខ្ញុំមិនអាចឆ្លើយសំណួរនេះបានទេ។ សូមសួរអំពីមេរៀន ឬលំហាត់របស់អ្នកវិញ។"
	}
	return "សំណួរនេះមិនពាក់ព័ន្ធនឹងការសិក្សាទេ។ សូមសួរអំពីមេរៀន មុខវិជ្ជា ឬលំហាត់របស់អ្នក។"
}

// persistRefusal stores a refusal so the conversation and feedback stay coherent.
func (s *service) persistRefusal(ctx context.Context, in AskInput, question, refusal string, verdict scopeVerdict) (*Answer, error) {
	conversation, err := s.conversationFor(ctx, in)
	if err != nil {
		return nil, err
	}
	userMessage := &Message{ConversationID: conversation.ID, Role: RoleUser, Content: question}
	if err := s.repo.CreateMessage(ctx, userMessage); err != nil {
		return nil, err
	}
	assistantMessage := &Message{ConversationID: conversation.ID, Role: RoleAssistant, Content: refusal}
	if err := s.repo.CreateMessage(ctx, assistantMessage); err != nil {
		return nil, err
	}

	request := &LLMRequest{
		ConversationID: &conversation.ID,
		MessageID:      &userMessage.ID,
		Provider:       "policy",
		Model:          "scope-precheck",
		PromptVersion:  prompts.TutorScopeV1,
		Status:         RequestRefused,
	}
	if err := s.repo.CreateLLMRequest(ctx, request); err != nil {
		s.log.WarnContext(ctx, "ai: failed to record refusal", slog.String("error", err.Error()))
	}

	usage, err := s.Usage(ctx, in.UserID)
	if err != nil {
		return nil, err
	}
	return &Answer{
		ConversationID: conversation.PublicID,
		MessageID:      assistantMessage.ID,
		Content:        refusal,
		Sources:        []Source{},
		Quota:          usage,
		Refused:        true,
	}, nil
}

// conversationFor returns the student's open conversation or creates one.
func (s *service) conversationFor(ctx context.Context, in AskInput) (*Conversation, error) {
	existing, err := s.repo.FindOpenConversation(ctx, in.UserID, in.Channel)
	if err == nil {
		return existing, nil
	}
	if !apperrors.Is(err, apperrors.CodeNotFound) {
		return nil, err
	}
	conversation := &Conversation{
		PublicID:  s.ids.New(),
		UserID:    in.UserID,
		Channel:   in.Channel,
		GradeID:   in.GradeID,
		SubjectID: in.SubjectID,
		Status:    "open",
	}
	if err := s.repo.CreateConversation(ctx, conversation); err != nil {
		return nil, err
	}
	return conversation, nil
}

// retrieve searches lesson chunks, embedding the query first.
func (s *service) retrieve(ctx context.Context, question string, in AskInput) ([]RetrievalHit, error) {
	if s.retriever == nil || s.embedder == nil {
		return nil, nil
	}
	hits, err := s.retriever.Search(ctx, question, RetrievalFilter{
		GradeID:   in.GradeID,
		SubjectID: in.SubjectID,
		Limit:     s.config.MaxContextChunks,
	})
	if err != nil {
		// Retrieval failure degrades the answer, it does not fail the request: the
		// prompt then tells the model to admit it has no lesson context.
		s.log.WarnContext(ctx, "ai: retrieval failed", slog.String("error", err.Error()))
		return nil, nil
	}
	return hits, nil
}

// renderedPrompt holds the assembled system and user prompts.
type renderedPrompt struct {
	System string
	User   string
}

// buildPrompt assembles the versioned prompt with retrieved context and recent
// history.
func (s *service) buildPrompt(question string, history []Message, hits []RetrievalHit, in AskInput) (renderedPrompt, error) {
	promptSet, err := prompts.Load()
	if err != nil {
		return renderedPrompt{}, apperrors.InternalMsg("load prompt templates").WithCause(err)
	}

	contextBlock := buildContextBlock(hits)
	system, err := promptSet.Render(prompts.TutorAnswerV1, map[string]string{
		"grade":   gradeLabel(in.GradeID),
		"subject": subjectLabel(in.SubjectID),
		"context": contextBlock,
	})
	if err != nil {
		return renderedPrompt{}, apperrors.InternalMsg("render system prompt").WithCause(err)
	}

	user, err := promptSet.Render(prompts.TutorQuestionV1, map[string]string{
		"question":       question,
		"recent_history": buildHistoryBlock(history),
	})
	if err != nil {
		return renderedPrompt{}, apperrors.InternalMsg("render question prompt").WithCause(err)
	}

	return renderedPrompt{System: system, User: user}, nil
}

// buildContextBlock renders retrieved chunks with their lesson titles so the
// model can cite them.
func buildContextBlock(hits []RetrievalHit) string {
	if len(hits) == 0 {
		return "គ្មានខ្លឹមសារមេរៀនដែលពាក់ព័ន្ធត្រូវបានរកឃើញទេ។ ត្រូវបញ្ជាក់ថាចម្លើយនេះមិនមកពីមេរៀន។"
	}
	var builder strings.Builder
	for i, hit := range hits {
		if i > 0 {
			builder.WriteString("\n\n")
		}
		fmt.Fprintf(&builder, "[%d] មេរៀន៖ %s\n%s", i+1, hit.LessonTitle, hit.TextKm)
	}
	return builder.String()
}

// buildHistoryBlock renders the recent conversation turns, bounded for the
// context budget.
func buildHistoryBlock(history []Message) string {
	if len(history) == 0 {
		return "(មិនមាន)"
	}
	var builder strings.Builder
	start := 0
	if len(history) > 6 {
		start = len(history) - 6
	}
	for _, message := range history[start:] {
		speaker := "សិស្ស"
		if message.Role == RoleAssistant {
			speaker = "គ្រូ"
		}
		fmt.Fprintf(&builder, "%s៖ %s\n", speaker, khmer.TruncateEllipsis(message.Content, 300))
	}
	return strings.TrimSpace(builder.String())
}

// postProcess validates and trims the model output before it is stored or sent.
// LLM output is untrusted: it is never executed and never used for billing.
func (s *service) postProcess(text, question string) string {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		return "សូមអភ័យទោស ខ្ញុំមិនអាចបង្កើតចម្លើយបានទេ។ សូមសាកល្បងម្តងទៀត។"
	}
	if normalized, err := khmer.Normalize(trimmed); err == nil {
		trimmed = normalized
	}
	// Telegram caps a message at 4096 characters; keep a safety margin and trim
	// by grapheme so Khmer clusters are never split.
	const maxTelegramChars = 3500
	if khmer.CountGraphemes(trimmed) > maxTelegramChars {
		trimmed = khmer.TruncateEllipsis(trimmed, maxTelegramChars)
	}
	// If the student wrote English, an English answer is acceptable; otherwise the
	// answer must contain Khmer, otherwise fall back to a Khmer notice.
	if !khmer.HasKhmer(question) && !khmer.HasKhmer(trimmed) {
		return trimmed
	}
	if !khmer.HasKhmer(trimmed) {
		s.log.Warn("ai: model answered without Khmer text")
		return "សូមអភ័យទោស ចម្លើយមិនអាចបង្ហាញជាភាសាខ្មែរបានទេ។ សូមសាកល្បងម្តងទៀត។"
	}
	return trimmed
}

// recordRetrieval logs which chunks grounded the answer.
func (s *service) recordRetrieval(ctx context.Context, requestID int64, hits []RetrievalHit) error {
	if len(hits) == 0 {
		return nil
	}
	logs := make([]RetrievalLog, 0, len(hits))
	for _, hit := range hits {
		logs = append(logs, RetrievalLog{
			LLMRequestID:  requestID,
			LessonChunkID: hit.ChunkID,
			Score:         hit.Score,
			Rank:          hit.Rank,
		})
	}
	return s.repo.CreateRetrievalLogs(ctx, logs)
}

// Usage returns today's quota snapshot for the student.
func (s *service) Usage(ctx context.Context, userID int64) (UsageSnapshot, error) {
	limit, ok, err := s.entitlements.LimitFor(ctx, userID, QuotaKeyAIQuestions)
	if err != nil {
		return UsageSnapshot{}, err
	}
	if !ok {
		limit = 0
	}
	periodStart, _ := s.period()
	used, err := s.repo.CurrentUsage(ctx, userID, QuotaKeyAIQuestions, periodStart)
	if err != nil {
		return UsageSnapshot{}, err
	}
	return s.snapshot(limit, used), nil
}

func (s *service) snapshot(limit, used int64) UsageSnapshot {
	remaining := limit - used
	if remaining < 0 {
		remaining = 0
	}
	return UsageSnapshot{Limit: limit, Used: used, Remaining: remaining}
}

// incrementUsage records one question against the daily counter.
func (s *service) incrementUsage(ctx context.Context, userID int64) (int64, error) {
	periodStart, periodEnd := s.period()
	return s.repo.IncrementUsage(ctx, userID, QuotaKeyAIQuestions, periodStart, periodEnd)
}

// period returns the UTC day boundaries used for daily quotas. Quotas reset at
// midnight Phnom Penh time, which is the student's day.
func (s *service) period() (time.Time, time.Time) {
	now := s.clock.Now()
	phnomPenh := time.FixedZone("ICT", 7*60*60)
	local := now.In(phnomPenh)
	start := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, phnomPenh)
	return start.UTC(), start.Add(24 * time.Hour).UTC()
}

// SubmitFeedback stores a thumbs up/down for an assistant message. Only the
// owner of the conversation may rate it.
func (s *service) SubmitFeedback(ctx context.Context, userID int64, messageID int64, rating, comment string) error {
	if rating != RatingUp && rating != RatingDown {
		return apperrors.Validation("rating must be up or down").WithDetail("rating", "invalid")
	}
	message, err := s.repo.FindMessage(ctx, messageID)
	if err != nil {
		return err
	}
	if message.Role != RoleAssistant {
		return apperrors.Validation("only tutor answers can be rated")
	}
	// Ownership is verified through the conversation that holds the message.
	if err := s.assertMessageOwner(ctx, message.ConversationID, userID); err != nil {
		return err
	}

	feedback := &MessageFeedback{MessageID: messageID, Rating: rating}
	if trimmed := strings.TrimSpace(comment); trimmed != "" {
		normalized, normErr := khmer.Normalize(trimmed)
		if normErr != nil {
			return apperrors.Validation("comment contains invalid text")
		}
		feedback.Comment = &normalized
	}
	return s.repo.UpsertFeedback(ctx, feedback)
}

// assertMessageOwner checks that the conversation belongs to the user.
func (s *service) assertMessageOwner(ctx context.Context, conversationID, userID int64) error {
	conversation, err := s.repo.FindConversationByID(ctx, conversationID)
	if err != nil {
		return err
	}
	if conversation.UserID != userID {
		return apperrors.NotFound("message not found")
	}
	return nil
}

// Messages returns a conversation's turns for the owner.
func (s *service) Messages(ctx context.Context, conversationPublicID string, userID int64, limit int) ([]Message, error) {
	conversation, err := s.repo.FindConversation(ctx, conversationPublicID)
	if err != nil {
		return nil, err
	}
	if conversation.UserID != userID {
		return nil, apperrors.NotFound("conversation not found")
	}
	return s.repo.ListRecentMessages(ctx, conversation.ID, limit)
}

// Stats returns AI counters for the admin overview.
func (s *service) Stats(ctx context.Context) (AIStats, error) { return s.repo.Stats(ctx) }

// ListRequests is the admin LLM log.
func (s *service) ListRequests(ctx context.Context, filter LLMRequestFilter) ([]LLMRequest, int64, error) {
	return s.repo.ListLLMRequests(ctx, filter)
}

// ListFeedback is the admin feedback list.
func (s *service) ListFeedback(ctx context.Context, filter FeedbackFilter) ([]FeedbackRow, int64, error) {
	return s.repo.ListFeedback(ctx, filter)
}

func toSources(hits []RetrievalHit) []Source {
	out := make([]Source, 0, len(hits))
	for _, hit := range hits {
		source := Source{
			LessonID:    formatInt(hit.LessonID),
			LessonTitle: hit.LessonTitle,
			Score:       hit.Score,
		}
		if hit.SectionID != nil {
			sectionID := formatInt(*hit.SectionID)
			source.SectionID = &sectionID
		}
		out = append(out, source)
	}
	return out
}

func formatInt(value int64) string { return fmt.Sprintf("%d", value) }

func gradeLabel(gradeID *int64) string {
	if gradeID == nil {
		return "មិនបានកំណត់"
	}
	return fmt.Sprintf("ថ្នាក់ %d", *gradeID)
}

func subjectLabel(subjectID *int64) string {
	if subjectID == nil {
		return "មិនបានកំណត់"
	}
	return fmt.Sprintf("មុខវិជ្ជា %d", *subjectID)
}
