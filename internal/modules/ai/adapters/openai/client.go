// Package openai adapts an OpenAI-compatible chat-completions and embeddings
// API to the ai module's LLMClient and Embedder interfaces.
//
// This is the only place in the code base that knows the provider wire format.
// `ARCHITECTURE.md` §6 requires provider SDKs to live inside `adapters/`, so the
// API shapes (request/response JSON) stay here and the rest of the code only
// sees internal types.
package openai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
)

// defaultTimeout bounds a single provider call when the caller does not configure
// one. The tutor service also imposes its own, tighter deadline per request.
const defaultTimeout = 45 * time.Second

// Config configures the chat-completions adapter.
type Config struct {
	// Provider is the stable name recorded on every llm_requests row.
	Provider string
	BaseURL  string
	APIKey   string
	// AnswerModel handles student questions.
	AnswerModel string
	// CheapModel handles classification and rewriting when configured.
	CheapModel string
	Timeout    time.Duration
}

// Client implements ai.LLMClient over the chat-completions wire format.
type Client struct {
	cfg  Config
	http *http.Client
}

// NewClient builds the adapter. A missing base URL is a configuration error that
// should surface at startup rather than on the first student question.
func NewClient(cfg Config) (*Client, error) {
	if strings.TrimSpace(cfg.BaseURL) == "" {
		return nil, fmt.Errorf("openai: base URL is required")
	}
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = defaultTimeout
	}
	return &Client{cfg: cfg, http: &http.Client{Timeout: timeout}}, nil
}

// Provider returns the configured provider name.
func (c *Client) Provider() string {
	if c.cfg.Provider == "" {
		return "openai-compatible"
	}
	return c.cfg.Provider
}

// Model returns the configured answer model.
func (c *Client) Model() string { return c.cfg.AnswerModel }

// chatRequest is the provider payload.
type chatRequest struct {
	Model       string        `json:"model"`
	Messages    []chatMessage `json:"messages"`
	MaxTokens   int           `json:"max_tokens,omitempty"`
	Temperature float64       `json:"temperature,omitempty"`
	Stop        []string      `json:"stop,omitempty"`
}

// chatMessage is one turn in the provider request.
type chatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

// chatResponse is the provider response.
type chatResponse struct {
	Choices []struct {
		Message      chatMessage `json:"message"`
		FinishReason string      `json:"finish_reason"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
	} `json:"usage"`
	Error *struct {
		Message string `json:"message"`
		Type    string `json:"type"`
	} `json:"error"`
}

// Generate performs one completion. The caller's context carries the deadline.
func (c *Client) Generate(ctx context.Context, in ai.GenerateInput) (ai.GenerateResult, error) {
	model := c.cfg.AnswerModel
	// A tiny output budget is the classifier/rewrite path: use the cheap model.
	if in.MaxTokens > 0 && in.MaxTokens <= 32 && c.cfg.CheapModel != "" {
		model = c.cfg.CheapModel
	}
	if model == "" {
		return ai.GenerateResult{}, apperrors.Unavailable("ai: no answer model is configured")
	}

	payload := chatRequest{
		Model: model,
		Messages: []chatMessage{
			{Role: "system", Content: in.SystemPrompt},
			{Role: "user", Content: in.UserPrompt},
		},
		MaxTokens:   in.MaxTokens,
		Temperature: in.Temperature,
		Stop:        in.StopSequences,
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return ai.GenerateResult{}, apperrors.InternalMsg("openai: encode completion request").WithCause(err)
	}

	endpoint := strings.TrimRight(c.cfg.BaseURL, "/") + "/chat/completions"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return ai.GenerateResult{}, apperrors.InternalMsg("openai: build completion request").WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.cfg.APIKey)

	resp, err := c.http.Do(req)
	if err != nil {
		return ai.GenerateResult{}, apperrors.Upstream("openai: completion request failed").WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return ai.GenerateResult{}, apperrors.Upstream("openai: read completion response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return ai.GenerateResult{}, apperrors.Upstream("openai: provider rejected the request (%d)", resp.StatusCode).
			WithDetail("status", resp.StatusCode)
	}

	var decoded chatResponse
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return ai.GenerateResult{}, apperrors.Upstream("openai: decode completion response").WithCause(err)
	}
	if decoded.Error != nil {
		return ai.GenerateResult{}, apperrors.Upstream("openai: provider error: %s", decoded.Error.Message)
	}
	if len(decoded.Choices) == 0 {
		return ai.GenerateResult{}, apperrors.Upstream("openai: provider returned no choices")
	}

	choice := decoded.Choices[0]
	return ai.GenerateResult{
		Text:         choice.Message.Content,
		InputTokens:  decoded.Usage.PromptTokens,
		OutputTokens: decoded.Usage.CompletionTokens,
		CostMicroUSD: estimateCostMicroUSD(model, decoded.Usage.PromptTokens, decoded.Usage.CompletionTokens),
		FinishReason: choice.FinishReason,
		Raw:          raw,
	}, nil
}

// estimateCostMicroUSD converts token usage to micro-USD using per-million-token
// rates. Prices are deployment configuration in a real rollout; these
// conservative defaults exist so cost is never silently unreported (a missing
// cost would hide spend from the admin dashboard).
func estimateCostMicroUSD(model string, inputTokens, outputTokens int) int64 {
	inputPerMillion, outputPerMillion := int64(500_000), int64(1_500_000)
	lower := strings.ToLower(model)
	if strings.Contains(lower, "mini") || strings.Contains(lower, "flash") {
		inputPerMillion, outputPerMillion = 150_000, 600_000
	}
	inputCost := int64(inputTokens) * inputPerMillion / 1_000_000
	outputCost := int64(outputTokens) * outputPerMillion / 1_000_000
	return inputCost + outputCost
}

// EmbedderConfig configures the embeddings adapter.
type EmbedderConfig struct {
	BaseURL    string
	APIKey     string
	Model      string
	Dimensions int
	Timeout    time.Duration
}

// Embedder implements ai.Embedder over the embeddings wire format.
type Embedder struct {
	cfg  EmbedderConfig
	http *http.Client
}

// NewEmbedder builds the embedding adapter.
func NewEmbedder(cfg EmbedderConfig) (*Embedder, error) {
	if strings.TrimSpace(cfg.BaseURL) == "" {
		return nil, fmt.Errorf("openai: embeddings base URL is required")
	}
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = defaultTimeout
	}
	return &Embedder{cfg: cfg, http: &http.Client{Timeout: timeout}}, nil
}

// Model returns the configured embedding model.
func (e *Embedder) Model() string { return e.cfg.Model }

// Dimensions returns the configured vector size. Changing it requires re-embedding
// into new rows, never updating the vector column in place.
func (e *Embedder) Dimensions() int {
	if e.cfg.Dimensions <= 0 {
		return 1536
	}
	return e.cfg.Dimensions
}

// Embed computes vectors for the given texts.
func (e *Embedder) Embed(ctx context.Context, texts []string) ([][]float32, error) {
	if len(texts) == 0 {
		return nil, nil
	}
	body, err := json.Marshal(map[string]any{
		"model": e.cfg.Model,
		"input": texts,
	})
	if err != nil {
		return nil, apperrors.InternalMsg("openai: encode embedding request").WithCause(err)
	}

	endpoint := strings.TrimRight(e.cfg.BaseURL, "/") + "/embeddings"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, apperrors.InternalMsg("openai: build embedding request").WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+e.cfg.APIKey)

	resp, err := e.http.Do(req)
	if err != nil {
		return nil, apperrors.Upstream("openai: embedding request failed").WithCause(err)
	}
	defer func() { _ = resp.Body.Close() }()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if err != nil {
		return nil, apperrors.Upstream("openai: read embedding response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, apperrors.Upstream("openai: embedding provider rejected the request (%d)", resp.StatusCode)
	}

	var decoded struct {
		Data []struct {
			Embedding []float32 `json:"embedding"`
		} `json:"data"`
	}
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return nil, apperrors.Upstream("openai: decode embedding response").WithCause(err)
	}
	if len(decoded.Data) != len(texts) {
		return nil, apperrors.Upstream("openai: embedding count mismatch: got %d for %d inputs", len(decoded.Data), len(texts))
	}

	out := make([][]float32, 0, len(decoded.Data))
	for i, item := range decoded.Data {
		if len(item.Embedding) != e.Dimensions() {
			return nil, fmt.Errorf("openai: embedding %d has %d dimensions, expected %d", i, len(item.Embedding), e.Dimensions())
		}
		out = append(out, item.Embedding)
	}
	return out, nil
}
