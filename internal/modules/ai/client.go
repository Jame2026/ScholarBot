package ai

import (
	"context"
	"fmt"
	"time"
)

// LLMClient is the provider-agnostic generation boundary. Provider SDKs live in
// adapters/ only; this interface is what the tutor service sees.
//
// Every call must be bounded by a timeout, a max output token budget and a retry
// policy implemented by the adapter, and must never be reachable from tests with
// a real provider (tests use FakeClient).
type LLMClient interface {
	Provider() string
	Model() string
	// Generate produces an answer for a system+user prompt.
	Generate(ctx context.Context, in GenerateInput) (GenerateResult, error)
}

// GenerateInput is one completion request.
type GenerateInput struct {
	SystemPrompt   string
	UserPrompt     string
	MaxTokens      int
	Temperature    float64
	StopSequences  []string
	// CacheKey enables provider-side caching for repeated questions when the
	// provider supports it.
	CacheKey string
}

// GenerateResult is one completion response with usage accounting.
type GenerateResult struct {
	Text         string
	InputTokens  int
	OutputTokens int
	CostMicroUSD int64
	FinishReason string
	Raw          []byte
}

// Embedder turns Khmer text into vectors for retrieval.
type Embedder interface {
	Model() string
	Dimensions() int
	Embed(ctx context.Context, texts []string) ([][]float32, error)
}

// RetrievalHit is one scored lesson chunk.
type RetrievalHit struct {
	ChunkID    int64
	LessonID   int64
	SectionID  *int64
	TextKm     string
	Score      float32
	Rank       int
	LessonTitle string
}

// Retriever finds lesson chunks relevant to a question, filtered by scope.
type Retriever interface {
	Search(ctx context.Context, query string, filter RetrievalFilter) ([]RetrievalHit, error)
}

// RetrievalFilter restricts retrieval to the student's context.
type RetrievalFilter struct {
	GradeID   *int64
	SubjectID *int64
	Limit     int
	MinScore  float32
}

// FakeClient is the deterministic stand-in used when LLM_ENABLED is false and in
// every unit test. It never performs network I/O.
type FakeClient struct {
	// Answer is returned verbatim when set.
	Answer string
	// Err forces a failure.
	Err error
}

// Provider returns a stable provider name for logs.
func (f *FakeClient) Provider() string { return "fake" }

// Model returns a stable model name for logs.
func (f *FakeClient) Model() string { return "fake-tutor" }

// Generate returns the configured answer.
func (f *FakeClient) Generate(_ context.Context, in GenerateInput) (GenerateResult, error) {
	if f.Err != nil {
		return GenerateResult{}, f.Err
	}
	answer := f.Answer
	if answer == "" {
		answer = "ចម្លើយគំរូសម្រាប់សំណួររបស់អ្នក។"
	}
	return GenerateResult{
		Text:         answer,
		InputTokens:  estimateTokens(in.SystemPrompt) + estimateTokens(in.UserPrompt),
		OutputTokens: estimateTokens(answer),
		CostMicroUSD: 0,
		FinishReason: "stop",
	}, nil
}

// FakeEmbedder produces deterministic vectors for tests and local development.
type FakeEmbedder struct {
	Dimension int
}

// Model returns a stable embedding model name.
func (f *FakeEmbedder) Model() string { return "fake-embedder" }

// Dimensions returns the configured vector size.
func (f *FakeEmbedder) Dimensions() int {
	if f.Dimension <= 0 {
		return 1536
	}
	return f.Dimension
}

// Embed returns pseudo-vectors derived from the text length so tests are stable.
func (f *FakeEmbedder) Embed(_ context.Context, texts []string) ([][]float32, error) {
	out := make([][]float32, 0, len(texts))
	for _, text := range texts {
		vector := make([]float32, f.Dimensions())
		for i := range vector {
			vector[i] = float32((len(text)*7 + i*13) % 1000) / 1000.0
		}
		out = append(out, vector)
	}
	return out, nil
}

// estimateTokens approximates a token count for fake usage accounting.
func estimateTokens(text string) int {
	tokens := len([]rune(text)) / 2
	if tokens < 1 {
		return 1
	}
	return tokens
}

// ErrProviderUnavailable marks an upstream model failure that should fall back
// to another provider or surface a friendly message.
var ErrProviderUnavailable = fmt.Errorf("ai: model provider unavailable")

// timeoutBudget bounds how long a single generation may take.
func timeoutBudget(base time.Duration) time.Duration {
	if base <= 0 {
		return 45 * time.Second
	}
	return base
}
