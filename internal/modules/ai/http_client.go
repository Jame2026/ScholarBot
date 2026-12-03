package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
)

// HTTPClientConfig configures the OpenAI-compatible chat completions adapter.
// The adapter is provider-agnostic within that wire format, which covers the
// major Khmer-capable providers.
type HTTPClientConfig struct {
	Provider    string
	BaseURL     string
	APIKey      string
	AnswerModel string
	CheapModel  string
	Timeout     time.Duration
}

// HTTPClient is the real model adapter. It lives in the ai module because it is
// the module's own upstream; provider-specific shapes stay inside it.
type HTTPClient struct {
	cfg  HTTPClientConfig
	http *http.Client
}

// NewHTTPClient builds the adapter.
func NewHTTPClient(cfg HTTPClientConfig) *HTTPClient {
	if cfg.Timeout <= 0 {
		cfg.Timeout = timeoutBudget(0)
	}
	return &HTTPClient{cfg: cfg, http: &http.Client{Timeout: cfg.Timeout}}
}

// Provider returns the configured provider name.
func (c *HTTPClient) Provider() string {
	if c.cfg.Provider == "" {
		return "openai-compatible"
	}
	return c.cfg.Provider
}

// Model returns the configured answer model.
func (c *HTTPClient) Model() string { return c.cfg.AnswerModel }

// chatRequest is the completions payload.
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

// chatResponse is the completions response.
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

// Generate performs one completion with a bounded timeout inherited from the
// caller's context.
func (c *HTTPClient) Generate(ctx context.Context, in GenerateInput) (GenerateResult, error) {
	model := c.cfg.AnswerModel
	// A tiny output budget is the classifier/rewrite path: use the cheap model.
	if in.MaxTokens > 0 && in.MaxTokens <= 32 && c.cfg.CheapModel != "" {
		model = c.cfg.CheapModel
	}
	if model == "" {
		return GenerateResult{}, apperrors.Unavailable("ai: no answer model is configured")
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
		return GenerateResult{}, apperrors.InternalMsg("ai: encode completion request").WithCause(err)
	}

	endpoint := strings.TrimRight(c.cfg.BaseURL, "/") + "/chat/completions"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return GenerateResult{}, apperrors.InternalMsg("ai: build completion request").WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.cfg.APIKey)

	resp, err := c.http.Do(req)
	if err != nil {
		return GenerateResult{}, apperrors.Upstream("ai: completion request failed").WithCause(err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return GenerateResult{}, apperrors.Upstream("ai: read completion response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return GenerateResult{}, apperrors.Upstream("ai: provider rejected the request (%d)", resp.StatusCode).
			WithDetail("status", resp.StatusCode)
	}

	var decoded chatResponse
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return GenerateResult{}, apperrors.Upstream("ai: decode completion response").WithCause(err)
	}
	if decoded.Error != nil {
		return GenerateResult{}, apperrors.Upstream("ai: provider error: %s", decoded.Error.Message)
	}
	if len(decoded.Choices) == 0 {
		return GenerateResult{}, apperrors.Upstream("ai: provider returned no choices")
	}

	choice := decoded.Choices[0]
	return GenerateResult{
		Text:         choice.Message.Content,
		InputTokens:  decoded.Usage.PromptTokens,
		OutputTokens: decoded.Usage.CompletionTokens,
		CostMicroUSD: estimateCostMicroUSD(model, decoded.Usage.PromptTokens, decoded.Usage.CompletionTokens),
		FinishReason: choice.FinishReason,
		Raw:          raw,
	}, nil
}

// estimateCostMicroUSD converts token usage to micro-USD using per-million-token
// prices. Prices are configuration in a real deployment; these conservative
// defaults exist so cost is never silently unreported.
func estimateCostMicroUSD(model string, inputTokens, outputTokens int) int64 {
	inputPerMillion, outputPerMillion := int64(500_000), int64(1_500_000)
	if strings.Contains(strings.ToLower(model), "mini") || strings.Contains(strings.ToLower(model), "flash") {
		inputPerMillion, outputPerMillion = 150_000, 600_000
	}
	inputCost := int64(inputTokens) * inputPerMillion / 1_000_000
	outputCost := int64(outputTokens) * outputPerMillion / 1_000_000
	return inputCost + outputCost
}

// HTTPEmbedderConfig configures the embeddings adapter.
type HTTPEmbedderConfig struct {
	BaseURL    string
	APIKey     string
	Model      string
	Dimensions int
	Timeout    time.Duration
}

// HTTPEmbedder is the real embedding adapter.
type HTTPEmbedder struct {
	cfg  HTTPEmbedderConfig
	http *http.Client
}

// NewHTTPEmbedder builds the embedding adapter.
func NewHTTPEmbedder(cfg HTTPEmbedderConfig) *HTTPEmbedder {
	if cfg.Timeout <= 0 {
		cfg.Timeout = timeoutBudget(0)
	}
	return &HTTPEmbedder{cfg: cfg, http: &http.Client{Timeout: cfg.Timeout}}
}

// Model returns the configured embedding model.
func (e *HTTPEmbedder) Model() string { return e.cfg.Model }

// Dimensions returns the configured vector size.
func (e *HTTPEmbedder) Dimensions() int {
	if e.cfg.Dimensions <= 0 {
		return 1536
	}
	return e.cfg.Dimensions
}

// Embed computes vectors for the given texts.
func (e *HTTPEmbedder) Embed(ctx context.Context, texts []string) ([][]float32, error) {
	if len(texts) == 0 {
		return nil, nil
	}
	body, err := json.Marshal(map[string]any{
		"model": e.cfg.Model,
		"input": texts,
	})
	if err != nil {
		return nil, apperrors.InternalMsg("ai: encode embedding request").WithCause(err)
	}

	endpoint := strings.TrimRight(e.cfg.BaseURL, "/") + "/embeddings"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, apperrors.InternalMsg("ai: build embedding request").WithCause(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+e.cfg.APIKey)

	resp, err := e.http.Do(req)
	if err != nil {
		return nil, apperrors.Upstream("ai: embedding request failed").WithCause(err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if err != nil {
		return nil, apperrors.Upstream("ai: read embedding response").WithCause(err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, apperrors.Upstream("ai: embedding provider rejected the request (%d)", resp.StatusCode)
	}

	var decoded struct {
		Data []struct {
			Embedding []float32 `json:"embedding"`
		} `json:"data"`
	}
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return nil, apperrors.Upstream("ai: decode embedding response").WithCause(err)
	}
	if len(decoded.Data) != len(texts) {
		return nil, apperrors.Upstream("ai: embedding count mismatch: got %d for %d inputs", len(decoded.Data), len(texts))
	}

	out := make([][]float32, 0, len(decoded.Data))
	for i, item := range decoded.Data {
		if len(item.Embedding) != e.Dimensions() {
			return nil, fmt.Errorf("ai: embedding %d has %d dimensions, expected %d", i, len(item.Embedding), e.Dimensions())
		}
		out = append(out, item.Embedding)
	}
	return out, nil
}
