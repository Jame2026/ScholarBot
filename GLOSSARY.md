# backend

> Go paths in this document (`cmd/`, `internal/`, `database/`, …) are relative to `backend/`.

The vocabulary of the ScholarBot backend: the Go modular monolith under `cmd/` and `internal/`.
Read this before naming anything in an issue, a test, an ADR, or a commit.

Synonym discipline: the **Avoid** column lists words that mean something else in this repo.
Using them invites a bug, because several of them are the subject of a `scholarscan` rule.

## Modules and processes

| Term | Meaning | Avoid |
|---|---|---|
| **process** | One of exactly five entrypoints: `api`, `bot`, `worker`, `scheduler`, `migrate`. One image, five commands. | "service" (means a Go service type), "app", "server" |
| **module** | A domain package under `internal/modules/` (`identity`, `catalog`, `ingestion`, `billing`, `payments`, `telegram`, `ai`, `notifications`, `admin`). Owns its tables and exposes a `Service` interface. | "package" (ambiguous), "microservice" |
| **service** | The use-case boundary inside a module (`billing.Service`). Owns business rules and transactions. | "manager", "usecase", "handler" |
| **repository** | The persistence boundary inside a module. Owns SQL, translates driver errors into `apperrors`. | "DAO", "store", "gateway" |
| **adapter** | A provider implementation under `modules/*/adapters/` (`khqr`, `payway`, `botapi`, `openai`). The only place provider wire formats exist. | "client" (reserved for the interface), "SDK" |
| **platform** | Cross-cutting infrastructure: `db`, `cache`, `queue`, `storage`, `logger`, `clock`, `idgen`. | "infra", "lib", "common" |
| **kernel** | The shared kernel under `internal/kernel/`: `apperrors`, `money`, `khmer`, `pagination`, `hashing`, `slug`. Tiny, stable, no I/O, imports no module or platform package. | "support", "util", "helper", "common" |

## Billing and payments

| Term | Meaning | Avoid |
|---|---|---|
| **plan** | A product (`free`, `pro`, `max`). Data, not a constant. | using `plan.code` in a decision |
| **plan_price** | One purchasable price of a plan: `amount_minor` + `currency` + `interval`. | "price" (ambiguous), "cost" |
| **entitlement** | A capability or limit derived from the active plan (`ai_questions_per_day`, `channel_access`). **The only basis for an access decision.** | `plan.code == "pro"`, "permission", "feature flag" |
| **subscription** | The access right: `pending → active → past_due → expired`. Only `billing.Service` writes its status. | "membership", "account" |
| **subscription_event** | Append-only record of one status transition. | "log", "history" |
| **order** | A checkout **intent** with an amount and an expiry. | "invoice", "cart", "payment" |
| **payment** | One gateway **attempt** for an order, keyed by unique `provider_ref`. | "transaction", "charge" |
| **webhook event** | The raw provider callback, persisted with a unique `event_id` before processing. | "notification", "callback" |
| **amount_minor** | Integer minor units (cents for USD, whole riel for KHR) plus `currency`. Never a float. | `float64`, `decimal`, "amount" alone |
| **reconciliation** | The job that asks the gateway about open orders to catch missed webhooks. | "sync", "poll" |

## Content and the tutor

| Term | Meaning | Avoid |
|---|---|---|
| **lesson** | A Khmer lesson. Served only when `published`. | "article", "page", "content" |
| **lesson_section** | One ordered typed block of a lesson: `text`, `example`, `exercise`, `summary`. | "paragraph", "block" |
| **lesson_chunk** | A retrieval unit: a slice of section text plus its embedding vector. | "embedding" (the vector is a field of a chunk) |
| **source_document** | An ingested file, identified by `external_ref` + `content_hash`. | "file", "upload" |
| **ingestion_run** / **run item** | One ingestion pass and one document's outcome inside it (`created`/`updated`/`skipped`/`failed`). | "import", "job" |
| **curriculum** | A grade+subject+year binding that owns chapters. | "course", "syllabus" |
| **entitlement check** | The quota/access test performed **before** an LLM call. | "gate", "limit check" |
| **prompt version** | The versioned identifier of a template (`tutor_answer.v1.km`) recorded on every `llm_requests` row. | "prompt" alone |
| **grounding** | Answering from retrieved lesson content; a weak retrieval must be admitted, not guessed. | "hallucination" (the failure, not the policy) |
| **retrieval log** | The rows recording which chunks grounded one request. | "trace", "debug log" |

## Identity and Telegram

| Term | Meaning | Avoid |
|---|---|---|
| **actor** | The authenticated caller attached to a request context by middleware. | "user" (the row), "principal" |
| **public_id** | The ULID returned to clients. Internal `id` is never exposed. | exposing `id`, "uuid" (it is a ULID) |
| **telegram_account** | The link between a user and a Telegram identity (`telegram_user_id` unique). | "profile", "chat" |
| **update** | One Telegram webhook payload, deduped by `update_id`. | "message" (that is one kind of update) |
| **conversation state** | A durable multi-step flow state in `telegram_conversation_states`, with expiry. | "session", "cache" |
| **chat_id** | The Telegram chat a bot message is delivered to. | "user_id" (a Telegram user id differs from a chat id) |
| **outbox** | `notifications_outbox`: the durable queue for outbound sends with retry and backoff. | "queue" (that is the job queue) |

## Cross-cutting

| Term | Meaning | Avoid |
|---|---|---|
| **apperrors** | The typed error package; every client-facing failure carries a stable `Code`. | `errors.New` for client-facing failures |
| **clock** | The injected time source. Business code never calls `time.Now()`. | `time.Now()`, `time.Since` |
| **transactor** | The interface that opens a transaction and hands the service a bound repository. | "unit of work", "tx manager" |
| **idempotent** | Safe to run twice with the same result. Required of webhook processing, jobs, and expiry sweeps. | "retry-safe" (implies more than is meant) |
| **claim check** | A `public_id` ownership test that returns *not found* rather than *forbidden*, so ids cannot be probed. | "authorization" (that is the role test) |
| **NFC** | Unicode normalization applied to Khmer before storing or hashing. | "encoding", "utf8 check" |
| **grapheme cluster** | The unit for truncation and length. Never bytes, never runes. | `len(s)`, `[]rune(s)` |
