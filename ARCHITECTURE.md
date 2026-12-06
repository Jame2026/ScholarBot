# ScholarBot Architecture

> Assumptions (edit if different): Go REST API with a Laravel-style layered structure, PostgreSQL
> (+ pgvector), Redis, a **modular monolith** deployed as several processes from one repo.
>
> Go paths in this document (`cmd/`, `internal/`, `database/`, …) are relative to `backend/`.

## 1. Purpose and Product Scope

ScholarBot is a **subscription-based study assistant** for Cambodian high school students (all
grades). Lesson content is in **Khmer**. Students use it mainly through **Telegram**.

Capabilities:
1. **Lesson content**: ingest lessons from documents, store relationally, serve via API.
2. **Subscription & payments**: plans, checkout through a payment gateway, entitlements.
3. **Telegram bot**: onboarding, lesson browsing, Q&A, account and subscription management.
4. **Telegram channel(s)**: broadcast content (tips, daily questions) and subscriber-only access.
5. **LLM tutor ("brain")**: answers student questions in Khmer, grounded in the ingested lessons
   (RAG), with quotas per plan.
6. **Admin & operations**: content review, user/subscription support, analytics, reconciliation.

> Frontend (student Mini App, admin dashboard, public site) is specified in `FRONTEND_ARCHITECTURE.md`.

## 2. Stack

| Concern | Choice |
|---|---|
| Language / HTTP | Go, Gin (behind `platform/httpx`; chi is an acceptable alternative) |
| API contract | **OpenAPI-first**: spec in `api/openapi/`, server stubs via oapi-codegen, TS types generated for the frontend |
| Async events | Transactional outbox + Redis queue (asynq) |
| Database | PostgreSQL 15+ with `pgvector` |
| Cache / queue / locks | Redis (asynq or equivalent for jobs) |
| Data access | **pgx + sqlc** (type-safe SQL; no ORM) |
| Migrations | golang-migrate (SQL) |
| Object storage | S3-compatible (source documents, exports) |
| Telegram | Bot API via webhook (library hidden behind `telegram` module interface) |
| LLM | Provider-agnostic gateway (Anthropic, OpenAI, etc. as adapters) |
| Payments | Provider-agnostic gateway (local Cambodian methods + cards as adapters) |
| Config / logs | Typed env config, `log/slog` JSON |
| Tests | `testing`, `testify`, `httptest`, testcontainers |

## 3. System Context

```
 Students ──► Telegram ──► (webhook) ──► cmd/bot ──┐
 Admins ───► Admin UI ───► cmd/api ────────────────┤
 Payment gateway ──(webhook)──► cmd/api ───────────┤──► Services ──► PostgreSQL / Redis
 Source docs ──► cmd/worker (ingestion) ───────────┤                │
                                                    └──► LLM provider, Payment provider,
                                                         Telegram API (outbound via adapters)
```

## 4. Processes (Entrypoints)

| Entrypoint | Role |
|---|---|
| `cmd/api` | Public/admin REST API, payment webhooks, health checks |
| `cmd/bot` | Telegram webhook receiver; enqueues or handles updates quickly |
| `cmd/worker` | Background jobs: ingestion, embeddings, LLM calls, notifications, reconciliation |
| `cmd/scheduler` | Cron-like triggers: subscription expiry, renewal reminders, channel sync, daily posts |
| `cmd/migrate` | Runs migrations |

All share `internal/` modules. Heavy or slow work (LLM calls, ingestion, broadcasts) never runs in
the webhook request path; it is queued and processed by the worker.

## 5. Backend Structure (Modular Monolith)

Why this shape: one deployable code base (simple for a small team, one database transaction
boundary) with **hard module boundaries enforced by the Go compiler**, so any module can later
become its own service without a rewrite.

```
backend/                                      # Go module root (repo: backend/ web/ docs/)
├── cmd/
│   ├── api/main.go                           # HTTP API + payment webhooks
│   ├── bot/main.go                           # Telegram webhook receiver
│   ├── worker/main.go                        # queue consumers (jobs, outbox relay)
│   ├── scheduler/main.go                     # cron triggers (single instance / locked)
│   └── migrate/main.go
├── api/
│   └── openapi/                              # OpenAPI spec (source of truth for API + frontend)
├── internal/
│   ├── app/                                  # COMPOSITION ROOT (only place that wires everything)
│   │   ├── api.go  bot.go  worker.go  scheduler.go
│   │   └── modules.go                        # constructs modules, passes contracts between them
│   ├── platform/                             # infrastructure, no business rules
│   │   ├── config/  logger/  clock/  idgen/
│   │   ├── db/                               # pgx pool, TxManager (unit of work), migrations runner
│   │   ├── cache/  queue/  storage/  lock/
│   │   ├── httpx/                            # router, middleware (auth, request id, rate limit, recover)
│   │   ├── outbox/                           # transactional outbox writer + relay
│   │   ├── eventbus/                         # publish/subscribe over the queue, inbox dedupe
│   │   └── telemetry/                        # OpenTelemetry traces, Prometheus metrics
│   ├── kernel/                               # shared kernel: tiny, stable, no module imports
│   │   ├── apperrors/  money/  khmer/  pagination/  hashing/  slug/  ids/  validate/
│   └── modules/
│       ├── identity/   catalog/   ingestion/   billing/   payments/
│       ├── telegram/   ai/   notifications/   admin/
│       └── <module>/                         # every module has this anatomy:
│           ├── <module>.go                   # PUBLIC CONTRACT: Service interface, DTOs, errors
│           ├── events.go                     # PUBLIC events this module publishes
│           ├── module.go                     # Register(): routes, jobs, event handlers
│           └── internal/                     # PRIVATE: other modules cannot import (compiler-enforced)
│               ├── domain/                   # entities, value objects, state machines, rules (pure Go, no IO)
│               ├── service/                  # use cases / application services, transactions
│               ├── repository/               # Postgres implementations
│               │   └── queries/*.sql         # sqlc input (owned by this module's tables only)
│               ├── transport/
│               │   ├── http/                 # controllers, requests, resources, routes (Laravel-style naming)
│               │   ├── bot/                  # Telegram handlers (telegram module)
│               │   ├── jobs/                 # queue job handlers
│               │   └── subscribers/          # handlers for other modules' events
│               └── adapters/                 # external providers (payment gateways, LLM, Telegram API)
├── database/
│   ├── migrations/                           # NNNNNN_<module>_description.up|down.sql
│   └── seeders/
├── prompts/  i18n/                           # LLM prompt templates, bot message catalogs
├── tests/{integration,e2e,evals,architecture}/
├── tools/scholarscan/                        # code scanner (see CODE_SCAN.md)
├── sqlc.yaml  Makefile  Dockerfile  go.mod
```

### Module rules
1. **Public surface = the module's root package** (`billing.go`, `events.go`): interfaces, DTOs,
   typed errors, event definitions. Nothing else is importable, because everything else lives
   under `internal/`.
2. A module's tables belong to that module only. No other module queries them; it calls the
   public `Service` or consumes events.
3. `domain/` has **zero** imports from platform, database, HTTP, or providers. It is where
   business rules live and is tested without mocks.
4. `adapters/` hold provider SDKs/clients and translate provider types to module types.
5. `internal/app/` is the only code that knows all modules; it injects one module's public
   interface into another (manual dependency injection, no globals, no service locator).
6. Module dependency graph must be acyclic. Allowed direction (examples):
   `telegram → billing, catalog, ai, identity`; `ai → catalog, billing(entitlements)`;
   `payments → billing`; `billing → identity`; `ingestion → catalog`; `notifications` is a leaf.
   Anything that would create a cycle becomes an **event** instead.

## 6. Layers, Communication, and Transactions

### 6.1 Layers inside a module
`transport → service → domain` and `service → repository`; `repository` and `domain` never
import `service` or `transport`.

| Layer | Does | Must NOT |
|---|---|---|
| transport/http (controller, request, resource) | Bind and validate input, call one service method, map result to response shape | Business logic, SQL, provider calls |
| transport/bot, jobs, subscribers | Same role for Telegram updates, queue jobs, and events | Business logic, SQL |
| service | Use cases, authorization policies, transactions, calls to other modules' contracts, publishes events | HTTP/Telegram types, raw SQL |
| domain | Rules, invariants, state machines (e.g., subscription transitions) | IO, `time.Now()`, context |
| repository | SQL via sqlc, mapping rows to domain objects | Business rules |
| adapters | Provider calls, retries, signature verification, error translation | Leaking provider types outward |

### 6.2 Communication between modules
- **Synchronous (query or command that needs an answer now)**: call the other module's public
  `Service` interface. Example: `ai` asks `billing.Entitlements.Limit(user, key)`.
- **Asynchronous (something happened, others may react)**: publish an event through the
  **transactional outbox**:
  1. The service writes its change and an `outbox_events` row in the **same DB transaction**.
  2. The relay (worker) publishes the event to the queue after commit.
  3. Subscribers handle it idempotently, recording `event_id` in an inbox table to dedupe.
- Events are past-tense facts with a version: `billing.subscription_activated.v1`,
  `payments.payment_succeeded.v1`, `catalog.lesson_published.v1`,
  `ingestion.lesson_changed.v1`.
- Example chain: `payments` verifies webhook → publishes `payment_succeeded` → `billing`
  activates subscription (own transaction) → publishes `subscription_activated` →
  `telegram` syncs channel access, `notifications` sends the confirmation, `ai` refreshes quotas.
- Never call external providers (payment, LLM, Telegram) inside a database transaction.

### 6.3 Transactions
- `platform/db.TxManager.WithTx(ctx, func(ctx) error)` opens a transaction; repositories read
  the transaction from the context, so services compose several repository calls atomically.
- One transaction per use case, opened in the service. Keep it short; lock rows with
  `SELECT ... FOR UPDATE` where concurrency matters (order activation, quota increments).

### 6.4 Persistence
- `pgx` + `sqlc`: SQL is written by hand in `queries/*.sql`, types are generated. No ORM,
  no hidden queries; easier to reason about locking, money, and idempotency.
- Repositories return domain objects, not generated row structs.
- Migrations are plain SQL, named with the owning module, and reviewed like code.

### 6.5 API contract and authorization
- **OpenAPI-first**: edit `api/openapi/`, generate server interfaces (oapi-codegen) that
  controllers implement, and generate TypeScript types for the frontend from the same spec.
  CI fails on spec/handler drift.
- Authentication in `platform/httpx` middleware (Mini App token, browser cookie session,
  admin session); **authorization is a service-level policy** (Laravel-gate style):
  `policy.Can(actor, "refund:create", resource)`, never only a route check.

### 6.6 Enforcement
- Compiler: `internal/` blocks cross-module imports of private code.
- Architecture tests in `tests/architecture/` (or `depguard`/`go-arch-lint`) assert the
  allowed module graph, "domain imports nothing", and "provider SDKs only in adapters".
- `scholarscan` rules SCH-GO-001 to SCH-GO-003 mirror these checks.

## 7. Data Model

All tables: `id BIGINT GENERATED ALWAYS AS IDENTITY`, `created_at`, `updated_at` (timestamptz).
Public identifiers exposed to clients/webhooks use a separate `public_id` (ULID/UUID), never the
internal `id`.

### 7.1 Identity
```
users                 id, public_id, display_name,
                      grade_id NULL → grades, locale (km|en), status, last_seen_at
roles                 id, code (UNIQUE), name_en, name_km, is_system
user_roles            id, user_id → users, role_id → roles, granted_by NULL → users,
                      granted_at, expires_at NULL      UNIQUE (user_id, role_id)
user_credentials      user_id → users (PK), email NULL (UNIQUE, lowercase), phone NULL (UNIQUE,
                      local form 0xxxxxxxx), password_hash (bcrypt); email or phone required
telegram_accounts     id, user_id → users, telegram_user_id (UNIQUE), username NULL,
                      chat_id, language_code, is_blocked, linked_at
auth_tokens           id, user_id, token_hash, expires_at           -- admin/API only
```

### 7.2 Catalog and Ingestion
```
grades                id, code, name_km, name_en, sort_order
subjects              id, code, name_km, name_en
curricula             id, grade_id, subject_id, academic_year          UNIQUE (grade_id, subject_id, academic_year)
chapters              id, curriculum_id, number, title_km, title_en NULL, sort_order
lessons               id, chapter_id, number, title_km, summary_km NULL, source_document_id,
                      content_hash, status (draft|published), sort_order
lesson_sections       id, lesson_id, type (text|example|exercise|summary), heading_km NULL,
                      body_km, sort_order
source_documents      id, external_ref (UNIQUE), title, mime_type, content_hash, last_ingested_at
ingestion_runs        id, started_at, finished_at, status, documents_seen, created, updated, skipped, error_summary
ingestion_run_items   id, ingestion_run_id, source_document_id, status, message
```

### 7.3 Billing (subscription)
```
plans                 id, code (UNIQUE), name_km, name_en, tier, is_active
plan_prices           id, plan_id, currency (USD|KHR), amount_minor BIGINT, interval (month|quarter|year),
                      interval_count, is_active
plan_entitlements     id, plan_id, key (e.g. ai_questions_per_day, channel_access, grade_scope), value JSONB
subscriptions         id, public_id, user_id, plan_id, plan_price_id, status
                      (pending|active|past_due|canceled|expired), current_period_start,
                      current_period_end, cancel_at_period_end, canceled_at NULL, grace_until NULL
subscription_events   id, subscription_id, type, from_status, to_status, reason, payload JSONB   -- append-only
coupons               id, code (UNIQUE), discount_type, discount_value, valid_from, valid_to, max_redemptions
coupon_redemptions    id, coupon_id, user_id, subscription_id
```

### 7.4 Payments
```
orders                id, public_id, user_id, subscription_id NULL, plan_price_id, coupon_id NULL,
                      currency, amount_minor, status (created|awaiting_payment|paid|failed|expired|refunded),
                      expires_at
payments              id, order_id, provider (e.g. khqr|payway|stripe), provider_ref (UNIQUE per provider),
                      method, currency, amount_minor, status, paid_at NULL, raw_response JSONB
payment_webhook_events id, provider, event_id (UNIQUE per provider), signature_valid BOOL,
                      payload JSONB, received_at, processed_at NULL, process_status, error NULL
refunds               id, payment_id, amount_minor, reason, status, provider_ref
```

### 7.5 Telegram
```
telegram_channels     id, telegram_chat_id (UNIQUE), kind (broadcast|subscribers_only), title,
                      required_entitlement NULL, invite_link NULL
telegram_channel_members id, channel_id, user_id, status (invited|member|removed), joined_at, removed_at
telegram_updates      id, update_id (UNIQUE), received_at, processed_at NULL, status    -- dedupe / audit
telegram_conversation_states id, telegram_account_id, state_key, data JSONB, expires_at
channel_posts         id, channel_id, kind, body_km, scheduled_at, sent_at NULL, telegram_message_id NULL, status
```

### 7.6 AI
```
lesson_chunks         id, lesson_id, lesson_section_id NULL, grade_id, subject_id, chunk_index, text_km,
                      token_count, embedding VECTOR(N), embedding_model, content_hash
conversations         id, public_id, user_id, channel (telegram|web), grade_id NULL, subject_id NULL, status
messages              id, conversation_id, role (user|assistant|system), content, created_at
llm_requests          id, conversation_id, message_id, provider, model, prompt_version,
                      input_tokens, output_tokens, cost_micro_usd, latency_ms, status, error NULL
retrieval_logs        id, llm_request_id, lesson_chunk_id, score, rank
message_feedback      id, message_id, rating (up|down), comment NULL
usage_counters        id, user_id, key, period_start, period_end, used BIGINT    UNIQUE (user_id, key, period_start)
```

### 7.7 Operations
```
notifications_outbox  id, user_id, channel (telegram), template_key, payload JSONB, status, attempts, next_attempt_at
outbox_events         id, event_id (UNIQUE), type, version, aggregate_type, aggregate_id, payload JSONB,
                      created_at, published_at NULL      -- written in the same tx as the change
processed_events      id, consumer, event_id, processed_at   UNIQUE (consumer, event_id)   -- inbox dedupe
audit_logs            id, actor_user_id NULL, action, subject_type, subject_id, metadata JSONB, created_at
feature_flags         id, key (UNIQUE), is_enabled, rules JSONB
```

Schema rules:
- Every FK is indexed and has an explicit `ON DELETE` (default `RESTRICT`).
- **Money is `amount_minor BIGINT` plus `currency`.** Never floats.
- Provider references and webhook event IDs are `UNIQUE` to guarantee idempotency.
- `subscription_events`, `payment_webhook_events`, and `audit_logs` are append-only.
- Embedding dimension `N` and model are recorded; changing models means re-embedding into new rows.

## 8. Subscription and Payment Architecture

### 8.1 Subscription state machine
```
pending ──paid──► active ──period ends, renewal paid──► active
                    │──period ends, unpaid──► past_due ──grace ends──► expired
                    │──user cancels──► active (cancel_at_period_end) ──► canceled/expired
```
All transitions go through `billing.Service` and write a `subscription_events` row.
No other code updates `subscriptions.status`.

### 8.2 Entitlements
Access checks use **entitlements**, not plan names: `billing.Service.Can(user, "channel_access")`
or `Limit(user, "ai_questions_per_day")`. A free tier is a plan with default entitlements.
Entitlements are cached briefly in Redis and invalidated on subscription change.

### 8.3 Checkout and payment flow
1. User selects a plan in the bot → `billing` creates `orders` (`awaiting_payment`, with expiry).
2. `payments` calls the gateway adapter (`PaymentGateway.CreateCharge`) → returns a payment
   link or QR payload → bot sends it to the user.
3. Gateway calls our **webhook** (`POST /webhooks/payments/{provider}`):
   verify signature → store in `payment_webhook_events` (unique `event_id`) → enqueue processing.
4. Worker processes the event idempotently: mark `payments` paid → mark `orders` paid →
   `billing.Activate/Renew` → notify user → sync channel access.
5. **Reconciliation job** periodically queries the gateway for `awaiting_payment` orders to catch
   missed webhooks and expires stale ones.

Rules: never trust the redirect/return URL as proof of payment; never store card data;
amounts are verified against the order before activation; all steps are idempotent.

### 8.4 Gateway abstraction
```go
type PaymentGateway interface {
    Name() string
    CreateCharge(ctx context.Context, in ChargeInput) (ChargeResult, error)
    GetCharge(ctx context.Context, providerRef string) (ChargeStatus, error)
    VerifyWebhook(headers http.Header, body []byte) (WebhookEvent, error)
    Refund(ctx context.Context, in RefundInput) (RefundResult, error)
}
```
Adapters live in `modules/payments/adapters/<provider>/`. Provider list (e.g. Bakong KHQR,
a local bank gateway, cards) is configuration, chosen per currency/method. Verify each provider's
current API and fees before implementing.

## 9. Telegram Architecture

- **Webhook mode** with a secret token header; `cmd/bot` acknowledges quickly (< 1s) and enqueues
  work. Updates are deduped by `telegram_updates.update_id`.
- **Handlers** are grouped by feature (`start`, `lessons`, `ask`, `subscribe`, `account`, `help`)
  and registered in a router; handlers call services only.
- **Conversation state** (multi-step flows like checkout or choosing grade/subject) is stored in
  `telegram_conversation_states` with expiry, not in memory.
- **Account linking**: `/start` creates or links `users` + `telegram_accounts`; grade and subject
  are collected during onboarding.
- **Messages** come from `i18n/` catalogs (Khmer default). No hard-coded user text in handlers.
- **Outbound** messages go through `notifications_outbox` with retry/backoff and rate limiting
  (respect Telegram limits, especially for broadcasts).
- **Channels**:
  - *Broadcast channel*: scheduled `channel_posts` sent by the scheduler.
  - *Subscribers-only channel/group*: the bot issues single-use invite links to active
    subscribers; a scheduled sync removes members whose entitlement lapsed
    (`telegram_channel_members`).
- Blocked bots (`403`) mark `telegram_accounts.is_blocked` and stop sending.

## 10. LLM Architecture

### 10.1 Components
```
Student question (Telegram)
   │
   ▼
ai.TutorService.Ask(user, question)
   ├─ entitlement + quota check (usage_counters)
   ├─ safety / scope pre-check (is this study-related?)
   ├─ query understanding (detect grade/subject, rewrite question)
   ├─ retrieval: embed query → pgvector search in lesson_chunks (filter by grade/subject)
   ├─ prompt assembly (versioned template + retrieved context + recent messages)
   ├─ LLMClient.Generate(...)            ← provider adapter
   ├─ post-process (Khmer output check, citations to lesson/section, length for Telegram)
   └─ persist: messages, llm_requests, retrieval_logs, usage_counters
```

### 10.2 Principles
- **Grounded answers**: the tutor answers from retrieved lesson content first; if retrieval is weak,
  it says so, or answers with a clear "general knowledge" note, per prompt policy.
- **Khmer first**: answer in Khmer unless the student writes in English. Evaluate embedding and
  generation models specifically on Khmer quality before choosing; record the choice in an ADR.
- **Provider-agnostic gateway**: `LLMClient` and `Embedder` interfaces; routing by task
  (cheap model for classification/rewrite, stronger model for answers). Fallback provider on
  failure or timeout.
- **Prompts are code**: stored in `prompts/` with a version string, logged per request
  (`prompt_version`), changed through PR with eval results.
- **Cost control**: per-plan quotas, max tokens, context budget, response caching for repeated
  questions, token/cost logging for every call.
- **Safety**: students are minors. Apply content policy, refuse unsafe or off-topic requests
  politely in Khmer, never include personal data in prompts, and keep logs free of secrets.
- **Async execution**: Telegram messages show a typing indicator; the answer is generated in the
  worker and sent when ready, with timeouts and a friendly error message.
- **Evaluation**: a fixed set of Khmer Q&A cases per subject in `tests/evals/`, run on prompt or
  model changes; thumbs up/down feedback feeds `message_feedback`.

### 10.3 Embedding pipeline
After ingestion publishes or changes a lesson: chunk sections (Khmer-aware, by section/paragraph,
with overlap) → compute embeddings via `Embedder` → upsert `lesson_chunks` keyed by
`content_hash` (unchanged chunks are not re-embedded). Deleted lessons remove their chunks.

## 11. Ingestion Pipeline

1. Discover sources and compare `content_hash`.
2. Read (docx, pdf, Google Docs) → normalize Khmer (NFC) → parse into chapter/lesson/sections.
3. Upsert in **one transaction per document**; mark new content `draft` until reviewed
   (or `published` if auto-publish is enabled by flag).
4. Enqueue embedding job for changed lessons.
5. Write `ingestion_runs` and items; unreadable documents are `skipped` with a reason.

## 12. API Design

- Surfaces: `/api/v1` (client), `/admin/v1` (back-office), `/webhooks/*` (providers, signature only).
- JSON `snake_case`; envelope `{ "data": ..., "meta": ... }`; errors
  `{ "error": { "code", "message", "details" } }`.
- Pagination `?page=&per_page=` (default 20, max 100).
- Resource examples: `GET /api/v1/lessons/{id}`, `GET /api/v1/plans`,
  `POST /api/v1/orders`, `GET /api/v1/me/subscription`, `POST /webhooks/payments/{provider}`.

## 13. Khmer Language Handling

- UTF-8 everywhere; NFC normalization on ingestion and before hashing.
- Do not truncate by bytes/runes; use grapheme-aware helpers (`kernel/khmer`).
- Khmer has no word spaces: do not rely on whitespace tokenization for search or chunking;
  use section/sentence boundaries (`។`, `៕`) and token budgets.
- Telegram messages: mind the 4096-character limit and Markdown/HTML escaping with Khmer text.

## 14. Security, Privacy, Compliance

- Users are likely **minors**: collect the minimum data, no unnecessary personal data, clear
  retention rules, and parental/consent policy where required (review applicable law).
- Secrets only via environment or a secret manager. Webhook secrets and bot token rotated on leak.
- Webhook endpoints verify signatures and are rate limited. Admin API requires authentication
  and a permission per route (`ROLES_PERMISSIONS.md`); sensitive actions are re-checked in the
  service and write `audit_logs`.
- No card data stored; only provider references.
- LLM prompts and logs must not contain secrets; conversation retention is configurable.
- Backups and restore tested; PII encrypted at rest at the infrastructure level.

## 15. Observability and Operations

- Structured logs with `request_id`, `user_public_id`, `telegram_update_id`, `order_public_id`.
- Metrics: webhook latency, job queue depth, LLM latency/cost/error rate, payment success rate,
  active subscriptions, retrieval hit quality.
- Alerts: failed payment processing, webhook signature failures spike, LLM provider errors,
  stuck jobs, reconciliation mismatches.
- Health endpoints: `/healthz` (process), `/readyz` (DB, Redis).
- Feature flags for risky features (new model, auto-publish, new payment method).

## 16. Deployment

- One Docker image, multiple commands (`api`, `bot`, `worker`, `scheduler`).
- Migrations run as a separate pre-deploy step.
- Environments: `local`, `staging`, `production`; staging uses provider sandboxes and a test bot.
- Horizontal scaling: `api`/`bot` stateless; `worker` scaled by queue depth; scheduler runs as a
  single instance (or with a lock).

## 17. Decision Records

Significant decisions (LLM/embedding provider, payment providers, queue choice, ORM) are recorded
as ADRs in `docs/adr/NNNN-title.md` with context, decision, consequences.

## 18. Roadmap Hooks (design for, do not build yet)

Parent/teacher accounts, quizzes and progress tracking, voice input, offline packs,
multi-curriculum support, analytics dashboards.
