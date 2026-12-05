# ScholarBot Architecture

> Assumptions (edit if different): Go REST API with a Laravel-style layered structure, PostgreSQL
> (+ pgvector), Redis, a **modular monolith** deployed as several processes from one repo.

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
| Language / HTTP | Go, Gin (kept behind `routes/`) |
| Database | PostgreSQL 15+ with `pgvector` |
| Cache / queue / locks | Redis (asynq or equivalent for jobs) |
| Data access | GORM **or** sqlc (pick one, do not mix) |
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

## 5. Module Layout

Each domain is a module with its own services, repositories, and models. Modules talk to each other
through **service interfaces**, never by reading another module's tables directly.

```
scholarbot/
├── cmd/{api,bot,worker,scheduler,migrate}/
├── internal/
│   ├── config/
│   ├── platform/                # Cross-cutting infrastructure
│   │   ├── db/  cache/  queue/  storage/  logger/  clock/  idgen/
│   ├── routes/                  # Route registration per surface (api, admin, webhooks)
│   ├── middleware/              # Auth, request ID, rate limit, recovery, webhook signature
│   ├── http/{controllers,requests,resources}/
│   ├── modules/
│   │   ├── identity/            # users, telegram accounts, roles, auth
│   │   ├── catalog/             # grades, subjects, curricula, chapters, lessons, sections
│   │   ├── ingestion/           # sources, parser, normalizer, mapper, runs
│   │   ├── billing/             # plans, prices, subscriptions, entitlements, coupons
│   │   ├── payments/            # orders, payments, gateway adapters, webhook events
│   │   ├── telegram/            # bot handlers, commands, conversation state, channels
│   │   ├── ai/                  # LLM gateway, RAG, prompts, conversations, usage, evals
│   │   ├── notifications/       # templates, outbound messages (Telegram, later email/SMS)
│   │   └── admin/               # back-office use cases, audit log
│   ├── apperrors/
│   └── support/                 # Pagination, money, khmer text, hashing, slug
├── database/{migrations,seeders}/
├── prompts/                     # Versioned LLM prompt templates (Khmer + English)
├── i18n/                        # Bot/user-facing message catalogs (km, en)
├── web/                         # Frontend monorepo (see FRONTEND_ARCHITECTURE.md)
├── tests/  docs/{adr,openapi}/
├── ARCHITECTURE.md  FRONTEND_ARCHITECTURE.md  CONVENTIONS.md  Makefile  go.mod
```

Inside each module: `service.go`, `repository.go`, `model.go`, `dto.go`, `errors.go`,
`adapters/` (external providers), `jobs/` (background handlers).

## 6. Layer Rules

Dependencies point downward only:
`routes → controllers → services → repositories → models`.

| Layer | Does | Must NOT |
|---|---|---|
| Controller / bot handler | Parse input, call one service method, format output | Contain business logic, touch DB |
| Request / Resource | Validate input / shape output | Query the DB, leak internal fields |
| Service | Business rules, orchestration, transactions, entitlement checks | Depend on HTTP or Telegram types |
| Repository | Persistence only | Contain business rules |
| Adapter | Talk to one external provider, translate to internal types | Leak provider types past its boundary |

- Services and repositories are interfaces; wiring is manual in `cmd/*/main.go`.
- `context.Context` is the first argument everywhere.
- **Provider SDKs live only inside `adapters/`.** The rest of the code sees internal interfaces
  (`PaymentGateway`, `LLMClient`, `TelegramClient`).

## 7. Data Model

All tables: `id BIGINT GENERATED ALWAYS AS IDENTITY`, `created_at`, `updated_at` (timestamptz).
Public identifiers exposed to clients/webhooks use a separate `public_id` (ULID/UUID), never the
internal `id`.

### 7.1 Identity
```
users                 id, public_id, display_name, role (student|admin|support),
                      grade_id NULL → grades, locale (km|en), status, last_seen_at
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
- Do not truncate by bytes/runes; use grapheme-aware helpers (`support/khmer`).
- Khmer has no word spaces: do not rely on whitespace tokenization for search or chunking;
  use section/sentence boundaries (`។`, `៕`) and token budgets.
- Telegram messages: mind the 4096-character limit and Markdown/HTML escaping with Khmer text.

## 14. Security, Privacy, Compliance

- Users are likely **minors**: collect the minimum data, no unnecessary personal data, clear
  retention rules, and parental/consent policy where required (review applicable law).
- Secrets only via environment or a secret manager. Webhook secrets and bot token rotated on leak.
- Webhook endpoints verify signatures and are rate limited. Admin API requires authentication
  and role checks; sensitive actions write `audit_logs`.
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
