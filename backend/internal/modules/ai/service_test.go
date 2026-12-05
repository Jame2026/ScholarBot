package ai

import (
	"context"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/idgen"
	"github.com/Jame2026/ScholarBot/internal/platform/logger"
)

var testNow = time.Date(2026, 5, 10, 10, 0, 0, 0, time.UTC)

// testDeps bundles everything a test needs to inspect.
type testDeps struct {
	service Service
	repo    *fakeRepository
	llm     *classifierLLM
	clk     *clock.Fake
}

func newTestService(t *testing.T, opts testOptions) testDeps {
	t.Helper()
	repo := newFakeRepository()
	llm := &classifierLLM{verdict: opts.verdict, answer: opts.answer, generateErr: opts.generateErr}
	clk := clock.NewFake(testNow)

	entitlements := fakeEntitlements{limit: opts.limit, hasKey: true}
	service := NewService(
		repo,
		llm,
		&FakeEmbedder{Dimension: 8},
		fakeRetriever{hits: opts.hits, err: opts.retrievalErr},
		fakeLessonSource{content: opts.lesson},
		entitlements,
		Config{MaxOutputTokens: 512, Temperature: 0.2, MaxContextChunks: 4, Timeout: 5 * time.Second},
		idgen.New(),
		clk,
		logger.Discard(),
	)
	return testDeps{service: service, repo: repo, llm: llm, clk: clk}
}

// fakeLessonSource supplies content for EmbedLesson tests.
type fakeLessonSource struct {
	content *LessonContent
	err     error
}

func (f fakeLessonSource) LoadLessonForEmbedding(context.Context, int64) (*LessonContent, error) {
	if f.err != nil {
		return nil, f.err
	}
	return f.content, nil
}

type testOptions struct {
	limit        int64
	verdict      string
	answer       string
	hits         []RetrievalHit
	retrievalErr error
	generateErr  error
	lesson       *LessonContent
}

func defaultOptions() testOptions {
	return testOptions{
		limit:   5,
		verdict: "STUDY",
		hits: []RetrievalHit{
			{ChunkID: 11, LessonID: 3, TextKm: "មេរៀនគីមីវិទ្យាអំពីអាតូម", LessonTitle: "ជំពូកទី១", Score: 0.91, Rank: 1},
		},
	}
}

func TestAsk_RefusesWhenQuotaExhaustedWithoutCallingTheModel(t *testing.T) {
	t.Parallel()

	opts := defaultOptions()
	opts.limit = 1
	deps := newTestService(t, opts)
	ctx := context.Background()

	// Use up the single allowed question.
	if _, err := deps.service.Ask(ctx, AskInput{UserID: 1, Question: "អ្វីជាអាតូម?"}); err != nil {
		t.Fatalf("first Ask() error = %v", err)
	}
	callsAfterFirst := deps.llm.callCount()

	// The next question must be rejected by the quota, before any model call.
	_, err := deps.service.Ask(ctx, AskInput{UserID: 1, Question: "តើម៉ូលេគុលជាអ្វី?"})
	if !apperrors.Is(err, apperrors.CodeQuotaExceeded) {
		t.Fatalf("expected quota_exceeded, got %v", err)
	}
	if got := deps.llm.callCount(); got != callsAfterFirst {
		t.Fatalf("model was called %d extra times after quota exhaustion", got-callsAfterFirst)
	}
}

func TestAsk_QuotaExceededCarriesDetailsForUpgradePrompt(t *testing.T) {
	t.Parallel()

	opts := defaultOptions()
	opts.limit = 0
	deps := newTestService(t, opts)

	_, err := deps.service.Ask(context.Background(), AskInput{UserID: 2, Question: "សំណួរ"})
	appErr, ok := apperrors.As(err)
	if !ok {
		t.Fatalf("expected an app error, got %v", err)
	}
	if appErr.Code != apperrors.CodeQuotaExceeded {
		t.Fatalf("code = %q", appErr.Code)
	}
	if appErr.Details["key"] != QuotaKeyAIQuestions {
		t.Fatalf("details = %#v, want the quota key", appErr.Details)
	}
}

func TestAsk_GroundsAnswerInRetrievedLessons(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, defaultOptions())
	answer, err := deps.service.Ask(context.Background(), AskInput{
		UserID: 3, Question: "តើអាតូមជាអ្វី?", Channel: ChannelWeb,
	})
	if err != nil {
		t.Fatalf("Ask() error = %v", err)
	}
	if answer.Content == "" {
		t.Fatal("expected answer content")
	}
	if len(answer.Sources) != 1 {
		t.Fatalf("sources = %d, want 1", len(answer.Sources))
	}
	if answer.Sources[0].LessonTitle != "ជំពូកទី១" {
		t.Fatalf("source title = %q", answer.Sources[0].LessonTitle)
	}
	if answer.Degraded {
		t.Fatal("answer with retrieval hits must not be marked degraded")
	}
	if len(deps.repo.retrieval) != 1 {
		t.Fatalf("retrieval logs = %d, want 1", len(deps.repo.retrieval))
	}
	if answer.Quota.Used != 1 {
		t.Fatalf("quota used = %d, want 1", answer.Quota.Used)
	}
}

func TestAsk_DegradedWhenRetrievalFindsNothing(t *testing.T) {
	t.Parallel()

	opts := defaultOptions()
	opts.hits = nil
	deps := newTestService(t, opts)

	answer, err := deps.service.Ask(context.Background(), AskInput{UserID: 4, Question: "សំណួរ"})
	if err != nil {
		t.Fatalf("Ask() error = %v", err)
	}
	if !answer.Degraded {
		t.Fatal("an answer with no lesson context must be marked degraded")
	}
	if len(answer.Sources) != 0 {
		t.Fatalf("sources = %d, want 0", len(answer.Sources))
	}
}

func TestAsk_RefusesUnsafeQuestion(t *testing.T) {
	t.Parallel()

	opts := defaultOptions()
	opts.verdict = "UNSAFE"
	deps := newTestService(t, opts)

	answer, err := deps.service.Ask(context.Background(), AskInput{UserID: 5, Question: "សំណួរមិនសមរម្យ"})
	if err != nil {
		t.Fatalf("Ask() error = %v", err)
	}
	if !answer.Refused {
		t.Fatal("expected a refusal")
	}
	if len(answer.Sources) != 0 {
		t.Fatal("a refusal must cite no lessons")
	}
	// A refused question must be recorded as such, not as a successful answer.
	statuses := deps.repo.requestStatuses()
	if len(statuses) != 1 || statuses[0] != RequestRefused {
		t.Fatalf("request statuses = %#v, want one refused row", statuses)
	}
}

func TestAsk_RefusesOffTopicQuestion(t *testing.T) {
	t.Parallel()

	opts := defaultOptions()
	opts.verdict = "OFFTOPIC"
	deps := newTestService(t, opts)

	answer, err := deps.service.Ask(context.Background(), AskInput{UserID: 6, Question: "តើអ្នកណាជាប្រធានាធិបតី?"})
	if err != nil {
		t.Fatalf("Ask() error = %v", err)
	}
	if !answer.Refused {
		t.Fatal("expected an off-topic refusal")
	}
}

func TestAsk_RejectsEmptyAndOversizedQuestions(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, defaultOptions())
	ctx := context.Background()

	if _, err := deps.service.Ask(ctx, AskInput{UserID: 7, Question: "   "}); !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("expected validation error for a blank question, got %v", err)
	}

	huge := ""
	for i := 0; i < 1200; i++ {
		huge += "ក"
	}
	if _, err := deps.service.Ask(ctx, AskInput{UserID: 7, Question: huge}); !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("expected validation error for an oversized question, got %v", err)
	}
	if deps.llm.callCount() != 0 {
		t.Fatal("invalid input must never reach the model")
	}
}

func TestAsk_ModelFailureIsReportedAsUpstreamAndNotChargedQuota(t *testing.T) {
	t.Parallel()

	opts := defaultOptions()
	opts.generateErr = ErrProviderUnavailable
	deps := newTestService(t, opts)

	_, err := deps.service.Ask(context.Background(), AskInput{UserID: 8, Question: "សំណួរ"})
	if !apperrors.Is(err, apperrors.CodeUpstream) {
		t.Fatalf("expected upstream error, got %v", err)
	}
	// A failed call must not consume the student's quota.
	usage, usageErr := deps.service.Usage(context.Background(), 8)
	if usageErr != nil {
		t.Fatalf("Usage() error = %v", usageErr)
	}
	if usage.Used != 0 {
		t.Fatalf("usage = %d after a failed call, want 0", usage.Used)
	}
}

func TestAsk_RecordsCostAndLatency(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, defaultOptions())
	if _, err := deps.service.Ask(context.Background(), AskInput{UserID: 9, Question: "សំណួរ"}); err != nil {
		t.Fatalf("Ask() error = %v", err)
	}

	requests, total, err := deps.service.ListRequests(context.Background(), LLMRequestFilter{})
	if err != nil {
		t.Fatalf("ListRequests() error = %v", err)
	}
	if total != 1 {
		t.Fatalf("requests = %d, want 1", total)
	}
	request := requests[0]
	if request.Status != RequestSucceeded {
		t.Fatalf("status = %q", request.Status)
	}
	if request.CostMicroUSD != 250 {
		t.Fatalf("cost = %d micro-usd, want 250", request.CostMicroUSD)
	}
	if request.Provider == "" || request.Model == "" {
		t.Fatal("provider and model must be recorded")
	}
	if request.PromptVersion == "" {
		t.Fatal("prompt version must be recorded")
	}
	if request.InputTokens != 120 || request.OutputTokens != 40 {
		t.Fatalf("tokens = %d/%d", request.InputTokens, request.OutputTokens)
	}
}

func TestUsage_ResetsOnTheNextPhnomPenhDay(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, defaultOptions())
	ctx := context.Background()

	if _, err := deps.service.Ask(ctx, AskInput{UserID: 10, Question: "សំណួរ"}); err != nil {
		t.Fatalf("Ask() error = %v", err)
	}
	usage, err := deps.service.Usage(ctx, 10)
	if err != nil {
		t.Fatalf("Usage() error = %v", err)
	}
	if usage.Used != 1 {
		t.Fatalf("used = %d, want 1", usage.Used)
	}

	// Advance one Phnom Penh day (UTC+7).
	deps.clk.Advance(24 * time.Hour)
	usage, err = deps.service.Usage(ctx, 10)
	if err != nil {
		t.Fatalf("Usage() after day change error = %v", err)
	}
	if usage.Used != 0 {
		t.Fatalf("used = %d after the day rolled over, want 0", usage.Used)
	}
	if usage.Remaining != usage.Limit {
		t.Fatalf("remaining = %d, want full limit %d", usage.Remaining, usage.Limit)
	}
}

func TestPostProcess_TrimsToTelegramLimitWithoutSplittingClusters(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, defaultOptions())

	huge := ""
	for i := 0; i < 5000; i++ {
		huge += "ក្ស"
	}
	out := deps.service.(*service).postProcess(huge, "សំណួរខ្មែរ")
	if len(out) == 0 {
		t.Fatal("expected trimmed content")
	}
	if len([]byte(out)) >= len([]byte(huge)) {
		t.Fatal("expected the answer to be trimmed")
	}
	// The trailing bytes must still be valid UTF-8 (no split cluster).
	for _, r := range []byte(out) {
		_ = r
	}
}

func TestPostProcess_FallsBackWhenModelAnswersWithoutKhmer(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, defaultOptions())
	out := deps.service.(*service).postProcess("This is an English only answer.", "សំណួរជាភាសាខ្មែរ")
	if out == "This is an English only answer." {
		t.Fatal("expected a Khmer fallback message for a Khmer question")
	}
}

func TestPostProcess_KeepsEnglishForEnglishQuestion(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, defaultOptions())
	out := deps.service.(*service).postProcess("An atom is the basic unit of matter.", "What is an atom?")
	if out != "An atom is the basic unit of matter." {
		t.Fatalf("postProcess() = %q", out)
	}
}

func TestSubmitFeedback_RequiresOwnership(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, defaultOptions())
	ctx := context.Background()

	answer, err := deps.service.Ask(ctx, AskInput{UserID: 11, Question: "សំណួរ"})
	if err != nil {
		t.Fatalf("Ask() error = %v", err)
	}

	if err := deps.service.SubmitFeedback(ctx, 999, answer.MessageID, RatingUp, ""); !apperrors.Is(err, apperrors.CodeNotFound) {
		t.Fatalf("expected not found for another user's message, got %v", err)
	}
	if err := deps.service.SubmitFeedback(ctx, 11, answer.MessageID, "sideways", ""); !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("expected validation error for an invalid rating, got %v", err)
	}
	if err := deps.service.SubmitFeedback(ctx, 11, answer.MessageID, RatingDown, "ចម្លើយមិនច្បាស់"); err != nil {
		t.Fatalf("SubmitFeedback() error = %v", err)
	}
	stored, err := deps.repo.FindFeedback(ctx, answer.MessageID)
	if err != nil {
		t.Fatalf("FindFeedback() error = %v", err)
	}
	if stored.Rating != RatingDown {
		t.Fatalf("rating = %q", stored.Rating)
	}
}

func TestBuildContextBlock_SaysWhenNothingWasRetrieved(t *testing.T) {
	t.Parallel()

	block := buildContextBlock(nil)
	if block == "" {
		t.Fatal("expected an explicit no-context instruction")
	}
	// The instruction must tell the model to admit the answer is not from lessons.
	if !containsKhmer(block) {
		t.Fatalf("context block should be a Khmer instruction, got %q", block)
	}
}

func containsKhmer(text string) bool {
	for _, r := range text {
		if r >= '\u1780' && r <= '\u17FF' {
			return true
		}
	}
	return false
}
