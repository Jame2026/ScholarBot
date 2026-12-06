# ScholarBot: Features, Functions, and Integrations

> Status audited against the code on **2026-12-05** (branch `refactor/backend-structure`).
> Backend code lives in `backend/`.
> Phases match `PROJECT.md` §7. Owner module names match `ARCHITECTURE.md`.
>
> **Legend:** `[x]` built and covered by unit tests · `[~]` partly built (see note) ·
> `[ ]` not built. "Built" means the code exists and its unit tests pass; nothing here has
> been verified end to end against a real database, Telegram, a payment sandbox or an LLM yet.
>
> Phases: **P1** Content foundation · **P2** Telegram bot · **P3** AI tutor ·
> **P4** Subscription and payments · **P5** Web apps · **P6** Growth

## 0. Access Rule (applies to everything in this file)

**No feature, endpoint, bot command, or job exists without a declared access rule.**
Permissions and roles are defined in `ROLES_PERMISSIONS.md` and in code in
`backend/internal/kernel/authz`. Every feature below has an **Access** column using these types:

| Type | Meaning |
|---|---|
| **Public** | No login needed (still rate limited) |
| **Own** | Signed-in user, own records only (`...:own` permission) |
| **Own + entitlement** | Own permission **and** the plan must allow it (quota, scope) |
| **Staff** | Requires the listed staff permission(s); **R** = reason + audit entry |
| **System** | Run by a system principal (`system:bot`, `system:worker`, `system:webhook`) |

Checklist for every new feature: (1) name the permission or entitlement, (2) enforce it in the
**service** (policy check), (3) add allow/deny tests per role, (4) write an audit entry if it
is sensitive. If a permission does not exist yet, add it to `ROLES_PERMISSIONS.md` and
`authz` first.

## 1. Features by Surface

### 1.1 Telegram bot (primary student entry)

| Done | Feature | Phase | Owner module | Access | Note |
|---|---|---|---|---|---|
| [~] | Onboarding: choose grade and language (Khmer default) | P2 | telegram, identity | Own: `profile:update:own` | Grade selection works; no language choice in the bot |
| [~] | Browse lessons by grade → subject → chapter → lesson | P2 | telegram, catalog | Own + entitlement: `lesson:read` + grade/subject scope | Lists lessons and links to the Mini App; no chapter → lesson drill-down in chat |
| [x] | Ask the AI tutor a question in Khmer | P3 | telegram, ai | Own + entitlement: `tutor:ask` + `ai_questions_per_day` | Answer generated in the worker (`ai.tutor_answer` job) |
| [~] | Show remaining daily question quota and upgrade path | P3 | telegram, ai, billing | Own: `subscription:read:own` | Only shown when the limit is hit; no "N left today" |
| [~] | Subscribe: pick a plan, receive payment link or QR | P4 | telegram, billing, payments | Own: `order:create:own` (plans list is Public) | Bot sends a link to the web checkout; no QR in chat |
| [x] | Payment confirmation message and subscription status | P4 | telegram, notifications | System: `system:worker` (sends to the owner of the order) | `subscription.activated` / `renewed` / `payment.failed` templates |
| [~] | Account: view plan, renewal date, cancel, change grade | P4 | telegram, billing, identity | Own: `subscription:read:own`, `subscription:cancel:own`, `profile:update:own` | Shows name and id only |
| [x] | Help and commands (`/start`, `/lessons`, `/ask`, `/subscribe`, `/account`, `/help`) | P2 | telegram | Public | |
| [ ] | Feedback on answers (thumbs up/down) | P3 | telegram, ai | Own: `feedback:create` | API and web support it; the bot has no buttons |

### 1.2 Telegram channel(s)

| Done | Feature | Phase | Owner module | Access | Note |
|---|---|---|---|---|---|
| [~] | Broadcast channel: scheduled posts (tips, daily questions) | P2 | telegram | Staff: `post:create`, `post:schedule`; delivery by System: `system:worker` | Scheduler dispatches due posts every minute; **no API to create a post** |
| [x] | Subscribers-only channel/group with single-use invite links | P4 | telegram, billing | Own + entitlement: `channel_access`; invites by System: `system:bot`; setup is Staff: `channel:manage` | |
| [x] | Automatic removal when a subscription lapses | P4 | telegram, billing | System: `system:worker` (driven by entitlement change) | `channel-sync` scheduler task, every 30 min |

### 1.3 Mini App and web (student)

| Done | Feature | Phase | Owner module | Access | Note |
|---|---|---|---|---|---|
| [x] | Mini App login from Telegram (`initData`) | P5 | identity | Public (verified `initData` issues a student session) | `POST /api/v1/auth/telegram-webapp` |
| [x] | Lesson reader with progress and large-text option | P5 | catalog | Own + entitlement: `lesson:read` + scope | |
| [x] | Tutor chat with source links to lessons and feedback | P5 | ai | Own + entitlement: `tutor:ask`, `conversation:read:own`, `feedback:create` | SSE via `/tutor/stream` |
| [x] | Plans page and checkout (QR / payment link, status polling) | P5 | billing, payments | Plans: Public; checkout: Own: `order:create:own`, `order:read:own` | No e2e test for checkout yet |
| [x] | Profile and settings (grade, language) | P5 | identity | Own: `profile:read:own`, `profile:update:own` | |
| [ ] | Offline reading of recently opened lessons | P5 | (frontend) | Own + entitlement: `lesson:read` (cache expires with the entitlement) | No service worker |
| [x] | Public landing, pricing, legal pages (Khmer + English) | P5 | (frontend) | Public | |
| [ ] | Request data export or deletion | P5 | identity | Own: `data:export:own`, `data:delete:own` | Permissions exist; no endpoint; privacy policy TBD |

### 1.4 Admin dashboard

| Done | Feature | Phase | Owner module | Access | Note |
|---|---|---|---|---|---|
| [~] | Staff login | P4 | identity, admin | Staff session (2FA proposed, not built) | **Blocker:** the dashboard calls `POST /admin/v1/auth/login` and `GET /admin/v1/auth/me`; the backend has neither |
| [x] | Lesson review: draft → published | P1 | catalog, admin | Staff: `lesson:review`, `lesson:publish` / `lesson:unpublish` | |
| [ ] | Lesson editing | P1 | catalog, admin | Staff: `lesson:create`, `lesson:update` | |
| [~] | Ingestion runs: status, skipped documents, errors | P1 | ingestion, admin | Staff: `ingestion:read`, `ingestion:run` | Viewing works; the dashboard's "refresh run" action has no backend endpoint |
| [~] | Staff roles management | P1 | identity, admin | Staff: `role:assign` (**R**); admin and owner roles need `role:assign:admin` (**R**) | Grant/revoke endpoints exist; no role list endpoint (`role:read`); the dashboard still reads a single `role` |
| [~] | Users and subscriptions: search, details, manual actions | P4 | identity, billing, admin | Staff: `user:read`, `user:update`, `user:suspend`; `subscription:read:any`; `subscription:grant`, `subscription:cancel:any` (**R**) | Subscription activate/cancel work; the user update form has no backend endpoint; PII masking not built |
| [x] | Orders and payments: details, refunds (with reason) | P4 | payments, admin | Staff: `order:read:any`, `payment:read`; `refund:create` (**R**) | Refund approval threshold (`refund:approve`) not built |
| [~] | Plans, prices, entitlements, coupons management | P4 | billing, admin | Staff: `plan:manage`, `coupon:manage` | Read-only plans page; no create/edit, no coupons |
| [~] | Channel posts: create, schedule, view status | P2 | telegram, admin | Staff: `post:create`, `post:schedule`, `post:publish`; mass send `broadcast:send` (**R**) | List and view only; the dispatch action has no backend endpoint |
| [x] | AI usage, cost, quality: requests, tokens, feedback | P3 | ai, admin | Staff: `ai_usage:read` | |
| [ ] | Prompts and model settings | P3 | ai, admin | Staff: `prompt:read`, `prompt:manage`, `prompt:publish`, `model_settings:manage` | |
| [ ] | Read a student's conversation | P3 | ai, admin | Staff: `conversation:read:any` (**R**, break-glass) | |
| [x] | Audit log viewer | P4 | admin | Staff: `audit:read` | |
| [ ] | Feature flags and settings | P4 | admin | Staff: `feature_flag:manage`, `settings:manage` | |

### 1.5 Growth candidates (not committed)

| Done | Feature | Phase | Access (new permissions to add first) |
|---|---|---|---|
| [ ] | Quizzes and exercises | P6 | Own + entitlement: `quiz:attempt:own` |
| [ ] | Progress tracking | P6 | Own: `progress:read:own` |
| [ ] | Parent reports | P6 | `parent` role: `progress:read:linked` |
| [ ] | Daily questions and streaks | P6 | Own + entitlement |
| [ ] | Offline content packs | P6 | Own + entitlement |
| [ ] | Analytics dashboards | P6 | Staff: `analytics:read` |

## 2. Functions by Backend Module

### identity
- [x] Create and link users with Telegram accounts
- [~] Roles and permissions: 5 human roles, permission catalog in `kernel/authz`, multiple roles
  per user (`user_roles`), permission checks on every route and in admin services (see
  `ROLES_PERMISSIONS.md`). Not built: system principals, 2FA, PII masking, break-glass reads
- [x] Mini App login (verify `initData`, issue short-lived token)
- [~] Browser login (Telegram Login or one-time code) and admin cookie sessions — sessions are
  resolved from a cookie, but there is no endpoint that creates one (no browser or staff login)
- [x] Track blocked accounts and last seen

### catalog
- [x] Grades, subjects, curricula (grade + subject + year)
- [x] Chapters, lessons, sections (text, example, exercise, summary)
- [~] Draft/published status; publish event for embeddings — publishing enqueues an embedding
  job directly; there is no event (the outbox does not exist yet)

### ingestion
- [x] Discover source documents and detect changes (`content_hash`)
- [~] Read Word, PDF, Google Docs — `.docx` only
- [x] Normalize Khmer text (NFC, zero-width handling)
- [x] Parse into chapter → lesson → sections
- [x] Idempotent upsert, one transaction per document
- [x] Run reports; mark unreadable documents as skipped with reason
- [x] Trigger embedding jobs for changed lessons
- [~] A way to start a run — `make ingest` / `cmd/ingest` (restored); not yet run against a real database,
  and nothing in the app enqueues `ingestion.run`

### billing
- [x] Plans, prices (USD/KHR), entitlements as data
- [x] Subscription state machine: pending, active, past_due, canceled, expired
- [x] Entitlement checks (`Can`, `Limit`) with cache invalidation
- [x] Renewal, grace period, expiry via scheduler
- [ ] Coupons and redemptions — tables and models only, no logic
- [x] Append-only subscription events

### payments
- [x] Orders with expiry
- [~] Payment gateway interface and provider adapters — KHQR, PayWay and fake adapters exist;
  not verified against provider sandboxes (provider still TBD)
- [x] Webhook verification, raw event storage, idempotent processing
- [x] Amount and currency verification before activation
- [x] Reconciliation job for missed webhooks (scheduler, every 5 min)
- [x] Refunds

### telegram
- [x] Webhook receiver with secret-token check and `update_id` dedupe
- [x] Command and callback handlers per feature
- [x] Conversation state with expiry
- [x] Khmer message catalogs; message splitting at 4096 characters
- [x] Channel membership sync and invite links
- [~] Scheduled channel posts — dispatch only; posts cannot be created through the API

### ai
- [x] Chunk lessons and compute embeddings (pgvector)
- [x] Retrieval filtered by grade and subject
- [x] Versioned prompts (Khmer-first), safety pre-check
- [~] LLM gateway with timeout, retry, fallback — timeout yes; no fallback provider
- [x] Quotas per plan, usage counters
- [x] Log requests, tokens, cost, latency, retrieval results
- [x] Message feedback and eval set for Khmer Q&A

### notifications
- [x] Outbox with retry/backoff and rate limiting
- [x] Templates (payment confirmed, renewal reminder, expiry notice)

### admin
- [x] Back-office use cases with permission checks
- [x] Audit logging of sensitive actions

### platform (shared infrastructure)
- [x] Config, structured logging, clock, ID generation
- [x] Database pool, transaction manager (GORM; ARCHITECTURE.md now requires pgx + sqlc)
- [~] Redis cache, queue, distributed locks — cache and queue yes; **the scheduler takes no
  lock**, so two scheduler instances would both run every task
- [ ] Transactional outbox and event bus with inbox dedupe
- [~] HTTP router and middleware (auth, request ID, rate limit, recovery) — built, but in
  `internal/routes` + `internal/middleware`, not `platform/httpx`
- [ ] Telemetry: traces and metrics

## 3. Integrations

| Done | Integration | Direction | Purpose | Notes |
|---|---|---|---|---|
| [~] | Payment gateway | Both | Create charges (out), signed webhooks (in) | KHQR and PayWay adapters written; provider **TBD**, untested against sandboxes |
| [~] | LLM provider | Out | Generate tutor answers | OpenAI-compatible adapter behind `LLMClient`; no fallback provider |
| [~] | Embedding model | Out | Vector embeddings for lessons | Behind `Embedder`; Khmer quality not yet evaluated |
| [x] | Telegram Bot API | Both | Webhook in; send messages, manage channels out | Rate limits and 403 block handling |
| [x] | Telegram Mini App SDK | Frontend | Theme, buttons, `initData` | Client-side only |
| [~] | Lesson documents | In | Source content (Word, PDF, Google Docs) | `.docx` only; licensing **TBD** |
| [x] | PostgreSQL + pgvector | Internal | Data and vector search | Migrations 000001–000009 |
| [x] | Redis | Internal | Queue, cache, locks, rate limits | Optional; in-memory drivers when `REDIS_ADDR` is empty |
| [x] | Object storage (S3-compatible) | Internal | Source documents, exports | |
| [~] | OpenAPI | Internal | Backend interfaces and frontend types | Spec in `docs/openapi/`; hand-written handlers, no codegen, and it has drifted (see §6) |
| [ ] | Observability stack | Internal | Logs, metrics, traces, alerts | Structured logs only |

## 4. Cross-Cutting Capabilities

- [x] Khmer-first text handling (NFC, grapheme-aware truncation, fonts, typography)
- [x] Security: signature checks, rate limits, audit log, no card data stored
- [ ] Privacy for minors: minimal data, retention rules, consent policy — policy decisions open
- [~] Feature flags for risky features — `feature_flags` table exists; auto-publish is an env
  setting, and no code reads the table
- [x] Idempotency on webhooks, jobs, and retried requests
- [~] CI with lint, tests, bundle-size check, quality gate — the gates run locally
  (`make check`, `pnpm check`, `scholarscan`); no CI workflow, no bundle-size check

## 5. Developer Tooling

| Done | Item | Purpose |
|---|---|---|
| [x] | `scholarscan` code scanner (wrapped analyzers, custom rules, optional LLM review) | Quality gate and convention checks |
| [x] | Skill `scholarbot-scan-fix` | Run scan, triage, fix, report |
| [x] | Skill `scholarbot-debug` | Systematic root-cause debugging with playbooks |
| [ ] | Automation task (ScholarBot workspace, repeats every N hours) | Scheduled AI work following the standards |
| [x] | Architecture tests (`tests/architecture/`) | Module graph and layer rules |
| [x] | Docs: `PROJECT.md`, `ARCHITECTURE.md`, `FRONTEND_ARCHITECTURE.md`, `CONVENTIONS.md`, `CODE_SCAN.md`, `FEATURES.md`, `ROLES_PERMISSIONS.md` | `SCH-AUTH-*` rules in `CODE_SCAN.md` are specified, not implemented in `scholarscan` |

## 6. Gaps Found in the Audit (by impact)

1. **Staff cannot log in.** The admin dashboard depends on `POST /admin/v1/auth/login` and
   `GET /admin/v1/auth/me`; the backend has no staff credential login. Needs a decision on the
   staff auth method (password, Telegram Login, or one-time code), and is access-control work.
2. **Ingestion only starts from the CLI.** `cmd/ingest` is restored; nothing in the app (admin
   dashboard, scheduler) enqueues `ingestion.run` yet.
3. **Frontend ↔ backend contract drift.** The dashboard calls endpoints that do not exist:
   update user, dispatch channel post, refresh ingestion run; the api-client calls
   `GET /api/v1/auth/me` while the backend serves `/api/v1/me`.
4. **Scheduler has no distributed lock** (CONVENTIONS.md §12): two instances double-run expiry,
   reconciliation and channel posts.
5. **No transactional outbox / events** (ARCHITECTURE.md §6.2), no LLM fallback provider, no
   coupons, no telemetry.
6. **Persistence is GORM**, while ARCHITECTURE.md and CONVENTIONS.md now require pgx + sqlc
   (and ADR-0002 still says GORM).
7. **Admin dashboard still gates on a single role.** It reads `session.role` with its own
   `can(role, ...)` map; it should read `permissions` from `/api/v1/me` instead. The backend
   keeps `role` (highest role held) in responses until it does.

## 7. Open Decisions (block some items above)

1. Payment provider and methods (affects all of §3 payments rows and P4).
2. LLM and embedding provider (affects P3).
3. First grades and subjects, and curriculum content permission (affects P1).
4. Plans, prices, free tier, trial (affects P4).
5. Backend language confirmed as Go (the code is Go).
6. Staff login method for the admin dashboard (blocks gap 1).
7. Support limits for manual grants and refunds, and the refund approval threshold
   (`ROLES_PERMISSIONS.md` §10 q3). Until decided, support holds neither permission.
