# ScholarBot Conventions

> Go paths in this document (`cmd/`, `internal/`, `database/`, …) are relative to `backend/`.

Rules for every contributor, human or AI agent. If a rule conflicts with existing code, follow this
document and note the conflict in the PR or run report. See `ARCHITECTURE.md` for structure,
modules and schema.

## 1. General Principles

1. Follow the existing structure and module boundaries; do not invent new patterns or top-level folders.
2. Keep changes small, focused, and tested.
3. Prefer clear and boring over clever.
4. Money, access control, and student data are high-risk: be conservative and add tests.
5. Every behavior change updates tests and, if public, the OpenAPI docs.

## 2. Go Code Style

- `gofmt`, `goimports`, and `golangci-lint` (config in repo) must pass; CI fails otherwise.
- Packages: short, lowercase, singular, no underscores. Files: `snake_case.go`, one main type per file.
- Exported `PascalCase`, unexported `camelCase`; acronyms uppercase (`ID`, `URL`, `HTTP`, `LLM`).
- Interfaces are small, named for behavior, and defined where they are used. Implementations are
  unexported structs returned from `New...` constructors.
- `context.Context` is the first parameter; never store it in a struct.
- No global mutable state, no `init()` wiring. Dependencies are injected in `cmd/*/main.go`.
- Functions stay under roughly 40 lines or do one thing.
- Comments explain **why**. Exported identifiers have doc comments starting with their name.
- Time comes from the `clock` interface (testable), never `time.Now()` in business logic.

### Errors
- Never ignore errors. Wrap with context: `fmt.Errorf("activate subscription %s: %w", id, err)`.
- Use typed errors from `apperrors` (`NotFound`, `Validation`, `Conflict`, `Forbidden`,
  `QuotaExceeded`, `Upstream`, `Internal`).
- Repositories translate DB errors; controllers/handlers do not inspect DB errors.
- No `panic` outside startup. External provider errors are wrapped as `Upstream` inside adapters.

### Logging
- `slog` with key/value pairs; include `request_id`, and where relevant `user_public_id`,
  `order_public_id`, `telegram_update_id`.
- Never log secrets, tokens, full payment payloads, Telegram bot token, or student message text
  at info level.

## 3. Module and Layer Conventions

| Layer | Naming | Example |
|---|---|---|
| Controller | `<Resource>Controller` | `OrderController.Store` |
| Bot handler | `<Feature>Handler` | `SubscribeHandler.OnPlanSelected` |
| Request / Resource | `<Action><Resource>Request`, `<Resource>Resource` | `CreateOrderRequest` |
| Service | `<Domain>Service` | `billing.Service.Activate` |
| Repository | `<Resource>Repository` | `SubscriptionRepository.FindActiveByUser` |
| Adapter | `<provider>.Client` implementing a module interface | `payway.Client` |
| Job | `<Verb><Noun>Job` | `ProcessPaymentWebhookJob` |

- Controller methods: `Index`, `Show`, `Store`, `Update`, `Destroy`. One service call per action.
- Repository methods: `FindByID`, `FindBy<Field>`, `List`, `Create`, `Update`, `Delete`, `Upsert`.
- Transactions are opened in **services**.
- **Modules never read another module's tables.** Call the other module's service interface.
- **Provider SDKs and HTTP clients are imported only inside `adapters/`.**
- Dependency direction inside a module: `transport → service → domain`, `service → repository`; `domain` imports nothing from platform, DB, HTTP, or providers.
- Another module is reached only through its **public contract** (root package) or its published events; never through its `internal/`.
- Cross-module reactions use the transactional outbox; never call providers inside a DB transaction.
- Persistence is `pgx` + `sqlc`; SQL lives in the owning module's `internal/repository/queries/`.
- The API is OpenAPI-first: change `api/openapi/` first, regenerate, then implement.

## 4. Database and Schema Conventions

- Tables: `snake_case`, plural (`lesson_sections`). Columns: `snake_case`.
- PK `id` (identity); externally visible IDs use a `public_id` (ULID/UUID) column. Never expose `id`.
- FK `<singular_table>_id`, indexed, explicit `ON DELETE` (default `RESTRICT`).
- Booleans `is_`/`has_`; timestamps `*_at` as `timestamptz`; every table has `created_at`, `updated_at`.
- Khmer text columns end `_km`, English `_en`.
- Fixed value sets use `CHECK` constraints or enum types.
- **Money**: `amount_minor BIGINT` + `currency` (ISO 4217). Never float/decimal-in-code math;
  use the `kernel/money` type.
- Natural keys get `UNIQUE` constraints. Provider references and webhook event IDs are `UNIQUE`
  (per provider) for idempotency.
- Append-only tables (`subscription_events`, `payment_webhook_events`, `audit_logs`) are never
  updated or deleted by application code.
- JSONB only for provider payloads and flexible metadata, not for core relational data.
- No triggers or stored procedures without an ADR.

### Migrations
- `database/migrations/NNNNNN_description.up.sql` / `.down.sql`, one logical change each, working `down`.
- Never edit a merged migration. Destructive changes need a PR note and data-safety check.
- Seeders hold reference data only (grades, subjects, plans) and are idempotent.

## 5. API Conventions

- Surfaces: `/api/v1`, `/admin/v1`, `/webhooks/*`. Plural nouns, kebab-case paths.
- JSON `snake_case`. Success `{ "data", "meta" }`; error `{ "error": { "code", "message", "details" } }`.
- Status codes: 200, 201, 204, 400, 401, 403, 404, 409, 422, 429, 500.
- Lists are paginated (default 20, max 100). Always return Resources, never models.
- Mutating endpoints that can be retried (orders, payments) accept an `Idempotency-Key` header.
- Breaking changes need a new version.

## 5A. Authorization Rules (see `ROLES_PERMISSIONS.md`)

- **Every endpoint, bot command, job, and event handler declares its access rule**: public, a
  permission, an entitlement, or a system principal. Nothing is implicitly open.
- Permissions are defined once in `internal/kernel/authz`. Routes declare theirs with
  `middleware.RequirePermission(authz.X)`; services performing sensitive actions repeat the check
  with `actor.Permissions.Require(authz.X)` before doing anything. Route middleware alone is not
  enough for sensitive actions.
- Check **permissions and entitlements**, never role names or plan codes
  (`if role == "admin"` and `plan.code == "premium"` are violations).
- Student actions are **own-scope**: the service verifies the resource belongs to the actor.
- Sensitive permissions (marked **R** in `ROLES_PERMISSIONS.md`) require a reason, are time-bound
  where applicable, and **write an `audit_logs` row** in the same transaction.
- New feature checklist: name the permission, add it to the catalog, enforce it in the service,
  add allow/deny tests for each role, update `FEATURES.md`.
- System principals (`system:bot`, `system:worker`, `system:webhook`) get the minimum set and are
  never used to impersonate staff.

## 6. Billing and Subscription Rules

- Only `billing.Service` changes `subscriptions.status`; every change writes a `subscription_events` row.
- Check access with **entitlements** (`Can`, `Limit`), never with `plan.code == "..."`.
- Plans, prices, and entitlements are data (seeded/admin-managed), not hard-coded constants.
- All periods use UTC; display in `Asia/Phnom_Penh` only at the presentation layer.
- Renewal, grace, and expiry logic lives in services and is driven by the scheduler; each job is
  idempotent and safe to re-run.

## 7. Payment Rules

- All gateways implement `PaymentGateway`; adding a provider means adding an adapter and
  config, not changing services.
- **Webhooks**: verify signature first → persist raw event (unique `event_id`) → enqueue → return
  `2xx` fast. Processing is idempotent and keyed on provider event/reference.
- Never treat a client redirect or a bot message as proof of payment; only a verified webhook or
  gateway lookup counts.
- Verify amount and currency against the order before activating anything.
- Never store card numbers or CVV; store provider references only.
- Refunds and manual adjustments are admin actions that write `audit_logs`.
- Sandbox credentials for non-production; production secrets never appear in code, logs, or tests.
- A reconciliation job must exist for every provider.

## 8. Telegram Rules

- Webhook with secret-token verification; acknowledge fast and offload slow work to the queue.
- Dedupe by `update_id`. Handlers must be idempotent.
- Handlers call services only; no SQL, no provider calls, no business rules in handlers.
- Multi-step flows store state in `telegram_conversation_states` with expiry; no in-memory state.
- All user-facing text comes from `i18n/<locale>/*.yaml` keys. Khmer is the default locale.
  No hard-coded strings in code.
- Escape user and Khmer content correctly for the chosen parse mode; keep messages under 4096
  characters (split intelligently).
- Outbound sends go through `notifications_outbox` with retry/backoff and rate limiting;
  handle `403` (blocked) by marking the account and stopping.
- Command names are lowercase English (`/start`, `/lessons`, `/ask`, `/subscribe`, `/account`, `/help`).
- Channel access changes (invite, removal) are driven by entitlements and logged.

## 9. LLM Rules

- All model calls go through `LLMClient` / `Embedder` interfaces in `modules/ai`; no provider SDK
  elsewhere.
- **Prompts live in `prompts/`** as versioned files (`tutor_answer.v3.km.tmpl`), never inline
  strings. Every call records `prompt_version`.
- Prompt or model changes must include eval results from `tests/evals/` in the PR.
- Every call has: timeout, max tokens, retry policy, fallback behavior, and writes an
  `llm_requests` row (tokens, cost, latency, status).
- Quotas are checked **before** the call and recorded **after** (`usage_counters`).
- Retrieval is filtered by grade/subject and logged (`retrieval_logs`). If retrieval is weak,
  the answer must say so rather than guess.
- Responses default to Khmer unless the student writes in English; validate output language and
  length before sending.
- Safety: students are minors. Enforce the content policy in the system prompt and pre-checks;
  never put personal data, secrets, or other users' data in prompts.
- LLM output is untrusted: never execute it, never use it to make billing or access decisions.
- Tests use a **fake `LLMClient`** with fixtures; no real API calls in unit tests. Real-provider
  tests run only in the separate eval job.

## 10. Khmer and Unicode Rules

- UTF-8 everywhere, no BOM. Normalize to **NFC** before storing or hashing.
- Do not truncate, reverse, or index by bytes/runes; use grapheme-aware helpers in `kernel/khmer`.
- Do not strip zero-width characters without reviewing context.
- Do not assume spaces separate words; chunk by section/sentence (`។`, `៕`) and token budget.
- Tests include real Khmer fixtures (headings, numerals `០១២៣`, punctuation).

## 11. Ingestion Conventions

- Idempotent (`external_ref` + `content_hash`); one transaction per document.
- New content is `draft` unless the auto-publish flag is on.
- Unreadable or ambiguous documents are `skipped` with a reason, never guessed.
- Changed lessons enqueue an embedding job; unchanged chunks are not re-embedded.
- Parsers are pure functions tested with fixtures in `testdata/`.

## 12. Background Jobs

- Jobs are idempotent, retry-safe, and have bounded retries with backoff.
- Job payloads contain IDs, not full objects.
- Scheduler jobs take a distributed lock so only one instance runs.
- Long-running jobs report progress and write run records.

## 13. Security and Privacy

- Minimize collected data; students are likely minors.
- Authenticate and authorize every admin endpoint; sensitive actions write `audit_logs`.
- Validate all input; parameterized queries only.
- Secrets only via environment/secret manager; `.env.example` documents keys without values.
- Rate limit public and webhook endpoints.
- PII is never logged; message content logging is configurable and off at info level.

## 14. Testing

- Test files next to code; integration tests in `tests/`; evals in `tests/evals/`.
- Table-driven tests with `t.Run`; names describe behavior
  (`TestBillingService_Activate_IsIdempotent`).
- Repositories: real PostgreSQL via testcontainers. Services: mocked interfaces.
  Controllers/handlers: `httptest` / fake Telegram updates.
- Provider adapters are tested against recorded fixtures; services use fake gateways.
- Required tests: webhook idempotency, subscription state transitions, entitlement checks,
  quota enforcement, Khmer text handling.
- Bug fixes ship with a regression test. Run `make lint test` before every commit.

## 15. Git and Review

- Branches: `feature/`, `fix/`, `chore/`, `ingest/<date>`. **Never commit directly to `main`.**
- Conventional Commits: `feat(billing): add grace period`, `fix(telegram): dedupe updates`.
- PRs describe what/why, list migrations, config changes, and risks; payment, access-control, and
  prompt changes need a second reviewer.
- No secrets, `.env` files, or generated binaries in commits.

## 16. Configuration

- Environment variables only, loaded into a typed, validated `config` struct; fail fast on missing
  required values.
- Naming: `APP_*`, `DB_*`, `REDIS_*`, `TELEGRAM_*`, `PAYMENT_<PROVIDER>_*`, `LLM_*`, `INGEST_*`.
- Risky features sit behind `feature_flags`.

## 17. Instructions for AI Agents and Automation

When running as an automated agent on this repository:

1. Read `ARCHITECTURE.md` and this file before changing code.
2. Match the nearest existing code; do not refactor unrelated files.
3. Use migrations for schema changes; never alter a database directly.
4. Do not touch payment, subscription-state, or access-control logic unless the task names it,
   and then add tests.
5. Never call real payment or LLM providers from tests; use fakes.
6. Never commit secrets, and never print them in logs or reports.
7. Run `make lint test`, fix failures, work on a branch, never on `main`.
8. Never delete or overwrite lesson, subscription, or payment data without a migration and an
   explicit note.
9. When a rule is unclear, choose the most conservative option and list it under
   "Needs human review".
10. End every run with a report: items processed, created/updated/skipped, code or schema
    changes, failures, open questions.
