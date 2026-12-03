// Package queue is the background job boundary. Webhook handlers, bot handlers
// and HTTP handlers enqueue work and return fast; the worker process executes
// handlers registered here. Two drivers exist: an in-memory one for local
// development and tests, and a Redis-backed one for staging and production.
package queue

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sort"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
)

// Job names used across modules. Keeping them in one place prevents typos
// between the producer and the worker registration.
const (
	JobIngestionRun        = "ingestion.run"
	JobEmbedLesson         = "ai.embed_lesson"
	JobTutorAnswer         = "ai.tutor_answer"
	JobPaymentWebhook      = "payments.process_webhook"
	JobPaymentReconcile    = "payments.reconcile"
	JobNotificationSend    = "notifications.send"
	JobSubscriptionExpiry  = "billing.expire_period"
	JobChannelSync         = "telegram.sync_channel_members"
	JobChannelPostDispatch = "telegram.dispatch_channel_post"
)

const defaultMaxRetry = 3

// Job is one unit of queued work. Payload holds ids only, never full objects.
type Job struct {
	ID      string          `json:"id"`
	Name    string          `json:"name"`
	Payload json.RawMessage `json:"payload"`
	Attempt int             `json:"attempt"`
}

// Decode unmarshals the payload into out.
func (j Job) Decode(out any) error {
	if len(j.Payload) == 0 {
		return errors.New("queue: empty payload")
	}
	if err := json.Unmarshal(j.Payload, out); err != nil {
		return fmt.Errorf("queue: decode %s payload: %w", j.Name, err)
	}
	return nil
}

// Handler executes a job. Returning an error triggers a retry with backoff
// until the retry budget is reached.
type Handler func(ctx context.Context, job Job) error

// Queue is the producer and consumer boundary.
type Queue interface {
	Enqueue(ctx context.Context, name string, payload any, opts ...Option) (string, error)
	Register(name string, handler Handler) error
	Start(ctx context.Context) error
	Shutdown(ctx context.Context) error
}

// Option tweaks a single enqueue.
type Option func(*enqueueOptions)

type enqueueOptions struct {
	maxRetry int
	delay    time.Duration
}

// MaxRetry overrides the default retry budget.
func MaxRetry(n int) Option {
	return func(o *enqueueOptions) { o.maxRetry = n }
}

// Delay postpones the first attempt.
func Delay(d time.Duration) Option {
	return func(o *enqueueOptions) { o.delay = d }
}

// base holds the shared handler registry and job logging.
type base struct {
	mu       sync.RWMutex
	handlers map[string]Handler
	log      *slog.Logger
	closed   bool
}

func newBase(log *slog.Logger) base {
	if log == nil {
		log = slog.Default()
	}
	return base{handlers: map[string]Handler{}, log: log}
}

// Register binds a handler to a job name. Registering twice is a programming
// error and is reported to the caller.
func (b *base) Register(name string, handler Handler) error {
	if name == "" || handler == nil {
		return errors.New("queue: handler name and function are required")
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if _, exists := b.handlers[name]; exists {
		return fmt.Errorf("queue: handler for %q already registered", name)
	}
	b.handlers[name] = handler
	return nil
}

func (b *base) handlerFor(name string) (Handler, bool) {
	b.mu.RLock()
	defer b.mu.RUnlock()
	h, ok := b.handlers[name]
	return h, ok
}

// dispatch runs one job and logs the outcome.
func (b *base) dispatch(ctx context.Context, job Job) error {
	handler, ok := b.handlerFor(job.Name)
	if !ok {
		b.log.ErrorContext(ctx, "queue: no handler registered", slog.String("job", job.Name), slog.String("job_id", job.ID))
		return fmt.Errorf("queue: no handler for %q", job.Name)
	}
	start := time.Now()
	err := handler(ctx, job)
	attrs := []any{
		slog.String("job", job.Name),
		slog.String("job_id", job.ID),
		slog.Int("attempt", job.Attempt+1),
		slog.Duration("duration", time.Since(start)),
	}
	if err != nil {
		b.log.ErrorContext(ctx, "queue: job failed", append(attrs, slog.String("error", err.Error()))...)
		return err
	}
	b.log.InfoContext(ctx, "queue: job completed", attrs...)
	return nil
}

func (b *base) isClosed() bool {
	b.mu.RLock()
	defer b.mu.RUnlock()
	return b.closed
}

func encodePayload(payload any) (json.RawMessage, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("queue: encode payload: %w", err)
	}
	return raw, nil
}

func newOptions(opts []Option) enqueueOptions {
	options := enqueueOptions{maxRetry: defaultMaxRetry}
	for _, opt := range opts {
		opt(&options)
	}
	if options.maxRetry < 1 {
		options.maxRetry = 1
	}
	return options
}

// Memory is an in-process queue used by local development and unit tests. By
// default it dispatches inline so tests observe effects immediately; the async
// variant runs handlers on background workers.
type Memory struct {
	base
	async    bool
	workers  int
	maxRetry int
	jobs     chan Job
	wg       sync.WaitGroup
	cancel   context.CancelFunc
}

// NewMemory builds a synchronous in-memory queue: Enqueue runs the handler
// before returning, and retries are immediate.
func NewMemory(log *slog.Logger) *Memory {
	return &Memory{base: newBase(log), workers: 1, maxRetry: defaultMaxRetry}
}

// NewMemoryAsync builds an in-memory queue whose handlers run on workers after
// Start, which is closer to production behaviour.
func NewMemoryAsync(workers int, log *slog.Logger) *Memory {
	if workers < 1 {
		workers = 1
	}
	return &Memory{
		base:     newBase(log),
		async:    true,
		workers:  workers,
		maxRetry: defaultMaxRetry,
		jobs:     make(chan Job, 256),
	}
}

// Enqueue adds a job.
func (m *Memory) Enqueue(ctx context.Context, name string, payload any, opts ...Option) (string, error) {
	if m.isClosed() {
		return "", errors.New("queue: closed")
	}
	options := newOptions(opts)
	raw, err := encodePayload(payload)
	if err != nil {
		return "", err
	}
	job := Job{ID: fmt.Sprintf("mem-%d", time.Now().UnixNano()), Name: name, Payload: raw}

	if options.delay > 0 {
		go func() {
			timer := time.NewTimer(options.delay)
			defer timer.Stop()
			select {
			case <-ctx.Done():
			case <-timer.C:
				m.deliver(ctx, job, options.maxRetry)
			}
		}()
		return job.ID, nil
	}
	m.deliver(ctx, job, options.maxRetry)
	return job.ID, nil
}

func (m *Memory) deliver(ctx context.Context, job Job, maxRetry int) {
	if !m.async {
		m.retry(ctx, job, maxRetry)
		return
	}
	select {
	case m.jobs <- job:
	case <-ctx.Done():
	}
}

func (m *Memory) retry(ctx context.Context, job Job, maxRetry int) {
	for attempt := 0; attempt < maxRetry; attempt++ {
		job.Attempt = attempt
		if err := m.dispatch(ctx, job); err == nil {
			return
		}
	}
}

// Start launches the background workers for the async variant.
func (m *Memory) Start(ctx context.Context) error {
	if !m.async {
		return nil
	}
	runCtx, cancel := context.WithCancel(ctx)
	m.cancel = cancel
	for i := 0; i < m.workers; i++ {
		m.wg.Add(1)
		go func() {
			defer m.wg.Done()
			for {
				select {
				case <-runCtx.Done():
					return
				case job, ok := <-m.jobs:
					if !ok {
						return
					}
					m.retry(runCtx, job, m.maxRetry)
				}
			}
		}()
	}
	return nil
}

// Shutdown stops workers and waits for them to exit.
func (m *Memory) Shutdown(ctx context.Context) error {
	m.mu.Lock()
	m.closed = true
	m.mu.Unlock()
	if m.cancel != nil {
		m.cancel()
	}
	done := make(chan struct{})
	go func() {
		m.wg.Wait()
		close(done)
	}()
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// Redis is a Redis-backed queue. Jobs live in a list per name; delayed and
// retried jobs sit in a sorted set promoted by a ticker. Delivery is
// at-least-once, so every handler must be idempotent.
type Redis struct {
	base
	client     *redis.Client
	workers    int
	cancel     context.CancelFunc
	wg         sync.WaitGroup
	promoteInt time.Duration
}

// NewRedis builds a Redis queue. Register every job, then Start.
func NewRedis(client *redis.Client, workers int, log *slog.Logger) *Redis {
	if workers < 1 {
		workers = 1
	}
	return &Redis{
		base:       newBase(log),
		client:     client,
		workers:    workers,
		promoteInt: time.Second,
	}
}

// Enqueue stores the encoded job.
func (r *Redis) Enqueue(ctx context.Context, name string, payload any, opts ...Option) (string, error) {
	options := newOptions(opts)
	raw, err := encodePayload(payload)
	if err != nil {
		return "", err
	}
	job := Job{ID: fmt.Sprintf("%d", time.Now().UnixNano()), Name: name, Payload: raw}
	encoded, err := json.Marshal(job)
	if err != nil {
		return "", fmt.Errorf("queue: encode job: %w", err)
	}
	pipe := r.client.TxPipeline()
	if options.delay > 0 {
		pipe.ZAdd(ctx, "queue:delayed", redis.Z{Score: float64(time.Now().Add(options.delay).Unix()), Member: string(encoded)})
	} else {
		pipe.RPush(ctx, "queue:"+name, encoded)
	}
	if _, err := pipe.Exec(ctx); err != nil {
		return "", fmt.Errorf("queue: enqueue %s: %w", name, err)
	}
	return job.ID, nil
}

// Start launches workers for every registered handler plus the delay promoter.
func (r *Redis) Start(ctx context.Context) error {
	r.mu.RLock()
	names := make([]string, 0, len(r.handlers))
	for name := range r.handlers {
		names = append(names, "queue:"+name)
	}
	r.mu.RUnlock()
	sort.Strings(names)

	runCtx, cancel := context.WithCancel(ctx)
	r.cancel = cancel

	r.wg.Add(1)
	go r.promoteLoop(runCtx)

	for _, queueName := range names {
		for i := 0; i < r.workers; i++ {
			r.wg.Add(1)
			go r.workerLoop(runCtx, queueName)
		}
	}
	return nil
}

func (r *Redis) promoteLoop(ctx context.Context) {
	defer r.wg.Done()
	ticker := time.NewTicker(r.promoteInt)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			now := fmt.Sprintf("%f", float64(time.Now().Unix()))
			members, err := r.client.ZRangeByScore(ctx, "queue:delayed", &redis.ZRangeBy{Min: "-inf", Max: now}).Result()
			if err != nil {
				r.log.ErrorContext(ctx, "queue: promote failed", slog.String("error", err.Error()))
				continue
			}
			for _, member := range members {
				var job Job
				if err := json.Unmarshal([]byte(member), &job); err != nil {
					r.client.ZRem(ctx, "queue:delayed", member)
					continue
				}
				if err := r.client.RPush(ctx, "queue:"+job.Name, member).Err(); err == nil {
					r.client.ZRem(ctx, "queue:delayed", member)
				}
			}
		}
	}
}

func (r *Redis) workerLoop(ctx context.Context, queueName string) {
	defer r.wg.Done()
	for {
		select {
		case <-ctx.Done():
			return
		default:
		}
		res, err := r.client.BLPop(ctx, 2*time.Second, queueName).Result()
		if err != nil {
			if errors.Is(err, redis.Nil) || errors.Is(err, context.Canceled) {
				continue
			}
			r.log.ErrorContext(ctx, "queue: pop failed", slog.String("queue", queueName), slog.String("error", err.Error()))
			time.Sleep(time.Second)
			continue
		}
		if len(res) != 2 {
			continue
		}
		var job Job
		if err := json.Unmarshal([]byte(res[1]), &job); err != nil {
			r.log.ErrorContext(ctx, "queue: decode failed", slog.String("error", err.Error()))
			continue
		}
		if err := r.dispatch(ctx, job); err != nil && job.Attempt < defaultMaxRetry {
			job.Attempt++
			if encoded, err := json.Marshal(job); err == nil {
				backoff := time.Duration(job.Attempt) * 5 * time.Second
				r.client.ZAdd(ctx, "queue:delayed", redis.Z{Score: float64(time.Now().Add(backoff).Unix()), Member: string(encoded)})
			}
		}
	}
}

// Shutdown stops workers and waits for them to exit.
func (r *Redis) Shutdown(ctx context.Context) error {
	r.mu.Lock()
	r.closed = true
	r.mu.Unlock()
	if r.cancel != nil {
		r.cancel()
	}
	done := make(chan struct{})
	go func() {
		r.wg.Wait()
		close(done)
	}()
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
