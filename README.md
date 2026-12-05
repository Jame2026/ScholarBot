# ScholarBot

A **subscription-based study assistant for Cambodian high-school students**.
Lesson content is in **Khmer**, and students mostly reach the product through
**Telegram** (a bot plus a Mini App); there is also a student web app and a staff
dashboard.

| Document | Contents |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Backend: processes, modules, schema, payments, LLM, ingestion |
| [`FRONTEND_ARCHITECTURE.md`](FRONTEND_ARCHITECTURE.md) | Next.js monorepo, Base UI, Mini App, i18n |
| [`CONVENTIONS.md`](CONVENTIONS.md) | Rules every contributor (human or agent) follows |
| [`docs/adr/`](docs/adr) | Decision records |
| [`docs/openapi/openapi.yaml`](docs/openapi/openapi.yaml) | The API contract |

## Capabilities

1. **Lesson content** — ingested from Word documents into a Khmer lesson
   hierarchy and served through the API and the bot.
2. **Subscriptions and payments** — plans, prices, entitlements, checkout through
   Cambodian payment gateways, verified webhooks, expiry and grace periods.
3. **Telegram bot** — onboarding, lesson browsing, Q&A, account and subscription
   management; slow work is queued, never done in the webhook path.
4. **Telegram channels** — scheduled broadcast posts and a subscribers-only
   channel kept in sync with entitlements.
5. **AI tutor** — a Khmer tutor grounded in the ingested lessons (RAG) with
   per-plan daily quotas, cost accounting and student feedback.
6. **Admin and operations** — content review, user/subscription support, payment
   reconciliation, an audit log and observability.

## Repository layout

```
scholarbot/
├── backend/              # Go module (go.mod, Makefile)
│   ├── cmd/{api,bot,worker,scheduler,migrate}/   # five processes, one code base
│   ├── cmd/ingest/       # one-shot ingestion tool
│   ├── internal/
│   │   ├── app/          # composition root: the only code that wires modules together
│   │   ├── routes/  middleware/  http/   # transport (moving into modules/*/internal/transport)
│   │   ├── platform/     # config, db, cache, queue, storage, clock, idgen, logger
│   │   ├── kernel/       # shared kernel: apperrors, money, khmer text, pagination, hashing, slug
│   │   └── modules/
│   │       ├── identity/  catalog/  ingestion/
│   │       ├── billing/   payments/  telegram/
│   │       └── ai/  notifications/  admin/
│   ├── database/{migrations,seeders}/
│   ├── prompts/          # versioned LLM prompt templates (also a Go package)
│   ├── i18n/             # bot/user-facing Khmer + English catalogs
│   ├── tests/{integration,evals,architecture}/
│   └── tools/scholarscan/
├── web/                  # Next.js monorepo (student app, admin app, packages)
└── docs/{adr,openapi}/
```

Layer rule, enforced by review: `routes → controllers/handlers → services →
repositories → models`, and provider SDKs live only inside `adapters/`.

## Quick start (backend)

Prerequisites: Go 1.24+, PostgreSQL 15+ with `pgvector`, Docker (for integration
tests), and optionally Redis (in-memory drivers are used when `REDIS_ADDR` is
empty).

```bash
cd backend
cp .env.example .env          # fill in DB_* and, for Telegram, the bot token
make migrate-up               # apply database migrations
make seed                     # load grades, subjects, plans, flags
make run-api                  # API on :8080
make run-worker               # background jobs (separate terminal)
make run-scheduler            # time-based jobs (separate terminal)
make run-bot                  # Telegram webhook receiver
```

Without `LLM_ENABLED=true` the tutor uses a deterministic fake provider, and
without a Telegram token the bot client is not built — local development never
calls a real model or payment provider.

Health checks: `GET /healthz` (process) and `GET /readyz` (dependencies).

## Quick start (frontend)

```bash
cd web
pnpm install
pnpm dev:student      # http://localhost:3000
pnpm dev:admin        # http://localhost:3001
pnpm check            # typecheck + lint + tests
```

See [`web/README.md`](web/README.md) for the package contract.

## Verification

```bash
cd backend
make check                    # gofmt + go vet + lint + unit tests
go test ./...                 # unit tests
make test-integration         # real PostgreSQL via testcontainers
make test-evals               # real model provider; eval results go in the PR
cd ../web && pnpm check       # frontend gate
```

## Operating notes

- **Payments:** a subscription is activated only from a verified webhook or an
  authoritative gateway lookup, with the amount checked against the order. A
  reconciliation job catches missed webhooks, and a redirect/return URL is never
  proof of payment.
- **Quotas:** access is decided by **entitlements**, never by plan name. Quotas
  are checked before an LLM call and recorded after it.
- **Khmer:** text is normalized to NFC, never truncated by bytes or runes, and
  messages are split by grapheme cluster for Telegram's 4096-unit limit.
- **Money:** `amount_minor` (integer) plus `currency`. No floats anywhere.
- **Security:** webhooks verify signatures before doing anything; admin
  mutations require a role check and CSRF token; sensitive actions require a
  reason and write an `audit_logs` row.

## Contributing

Follow [`CONVENTIONS.md`](CONVENTIONS.md). Never commit to `main`, use
Conventional Commits with a scope (`feat(billing): add grace period`), and attach
migration, config and risk notes to the PR. Payment, access-control and prompt
changes need a second reviewer.
