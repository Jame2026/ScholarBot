# ScholarBot Debug Playbooks

Read the section that matches the symptom. Each playbook lists: symptoms, likely causes (ranked),
how to verify, and the usual fix. All SQL is **read-only** and uses the schema in
`ARCHITECTURE.md`; adapt names if the schema changed.

## Contents
1. Payments and orders
2. Subscriptions and entitlements
3. Telegram bot and channels
4. Mini App / web authentication
5. LLM tutor and retrieval
6. Ingestion and Khmer text
7. Database
8. Background jobs and scheduler
9. Go runtime (races, leaks, nil, context)
10. Next.js and Base UI frontend
11. Quick command cheatsheet

---

## 1. Payments and orders

### 1.1 Customer paid but subscription not active
Likely causes: webhook never arrived; signature check failed; event stored but not processed
(job failed or queue stuck); amount/currency mismatch rejected; order already expired before
payment arrived; activation raced with expiry; entitlement cache not invalidated.

Verify:
```sql
select o.public_id, o.status as order_status, o.expires_at, o.amount_minor, o.currency,
       p.status as payment_status, p.provider_ref, p.paid_at,
       s.public_id as sub, s.status as sub_status, s.current_period_end
from orders o
left join payments p on p.order_id = o.id
left join subscriptions s on s.id = o.subscription_id
where o.public_id = :order_public_id;

select provider, event_id, signature_valid, process_status, error, received_at, processed_at
from payment_webhook_events
where received_at > now() - interval '2 days'
order by received_at desc limit 50;

select type, from_status, to_status, reason, created_at
from subscription_events where subscription_id = :sub_id order by created_at;
```
Interpretation: no webhook row means delivery/URL/firewall/provider config; `signature_valid=false`
means secret or raw-body handling (body must be verified **before** JSON parsing/re-serialization);
`process_status` failed means read `error` and the job log; paid payment but pending sub means
activation path failed after payment (check transaction boundaries and retries).
Fix: make processing idempotent and retryable; run the reconciliation job; add a repair job for
affected orders; add alert on "payment paid, order not paid after N minutes".

### 1.2 Duplicate activation / double extension / double charge
Causes: webhook retried and processed twice (no unique `event_id` guard); two providers' events
for the same order; client retried `POST /orders` without `Idempotency-Key`; reconciliation job
and webhook both activating without a lock.
Verify: duplicate `subscription_events` of type activate for one order; two `payments` rows
with one `order_id`; webhook rows with the same `event_id` (should be impossible: unique index).
Fix: unique constraints (`provider, event_id`, `provider, provider_ref`); activation guarded by
order status transition inside one transaction (`UPDATE ... WHERE status='awaiting_payment'` and
check rows affected); row lock on the order.

### 1.3 Webhook signature fails
Causes: wrong secret per environment; body modified by middleware before verification; header
name or encoding mismatch; clock skew on timestamped signatures; sandbox vs production keys.
Verify with a recorded fixture through `VerifyWebhook` in a unit test; compare raw bytes.

### 1.4 Wrong amount or currency
Causes: float math; `amount_minor` vs major units confusion (USD cents vs KHR); coupon applied
twice; rounding. Verify with table-driven tests on `support/money`. Fix: integer minor units only.

### 1.5 Order stuck in `awaiting_payment`
Causes: reconciliation job not running; provider lookup error swallowed; expiry job not
scheduled; scheduler lock held. Verify scheduler logs and the lock key in Redis.

---

## 2. Subscriptions and entitlements

### 2.1 User has access after expiry (or loses access while active)
Causes: expiry/renewal job not idempotent or not running; grace period logic; timezone (UTC vs
Asia/Phnom_Penh) off-by-one at period boundaries; entitlement cache TTL/invalidations; status
changed outside `billing.Service`; channel membership sync lagging.
Verify: `subscriptions.current_period_end`, `grace_until`, `subscription_events`; entitlement
value from the API vs DB; scheduler logs; Redis cache key TTL.
Fix: single status owner (`billing.Service`), clock interface in tests, invalidate cache on every
transition, boundary tests (one second before/after period end).

### 2.2 Quota not enforced / reset wrong
Causes: counter key period computed in local time; check before call but increment missing on
failure path; concurrent requests exceed limit (non-atomic check+increment).
Verify `usage_counters` rows for the period. Fix: atomic increment with limit check
(single SQL `UPDATE ... WHERE used < limit RETURNING` or Redis script).

---

## 3. Telegram bot and channels

### 3.1 Bot not replying
Causes ranked: webhook URL/secret mismatch or certificate/HTTPS; webhook returning non-2xx
(Telegram retries and backs off); `cmd/bot` down; queue/worker down so replies never sent;
user blocked the bot (`403`); handler panic recovered silently; rate limited (`429`).
Verify: `getWebhookInfo` fields (pending count, last error) via the Bot API with the token in
env (never print the token); `telegram_updates` for the `update_id`; outbox rows
(`notifications_outbox.status`, `attempts`, `next_attempt_at`); worker logs.

### 3.2 Duplicate replies
Causes: update not deduped by `update_id`; handler slow so Telegram retried; outbox retry after
success but before status update. Fix: dedupe on insert, ack fast, idempotent send with a
stored message key.

### 3.3 Khmer message broken or rejected
Causes: parse mode escaping (Markdown/HTML special chars), message over 4096 chars, splitting
inside a grapheme cluster, missing i18n key falling back to raw key.
Fix: use the shared splitter (grapheme-aware), escape per parse mode, add i18n key checks (rule
SCH-REPO-004).

### 3.4 Channel access wrong
Causes: invite link reused/expired; membership sync job failed; bot lacks admin rights in the
channel; `telegram_channel_members` out of date after subscription change.
Verify: bot permissions in the chat, membership rows, sync job logs.

### 3.5 Flood limits during broadcast
Fix: throttle (queue with per-second limits), spread over time, honor `retry_after`.

---

## 4. Mini App / web authentication

### 4.1 `initData` rejected
Causes: validated with wrong bot token (staging vs production); `auth_date` too old; data
modified or re-encoded before validation; hash computed over wrong field ordering; server
clock skew.
Verify with a captured (non-sensitive, test-bot) `initData` in a unit test of the validator.

### 4.2 Session lost / loop of logins
Causes: cookie `SameSite`/`Secure` wrong inside Telegram WebView; token only in memory and
page reloaded without `initData`; CORS/credentials mismatch; Next.js middleware redirect loop.
Verify in network tab: `Set-Cookie` attributes, redirect chain, `Access-Control-*` headers.

---

## 5. LLM tutor and retrieval

### 5.1 Answer is wrong, English instead of Khmer, or hallucinated
Check in order: `llm_requests` row (model, `prompt_version`, tokens, status); retrieval logs
(`retrieval_logs`: were relevant chunks found, scores, ranks); the **assembled prompt** (is the
Khmer language instruction present, was context truncated by the token budget, is chat history
dominating); model/provider fallback in effect; temperature/params.
Causes: retrieval empty because lesson unpublished or wrong grade/subject filter; stale
embeddings after lesson change; embedding model mismatch between index and query; chunking
split an answer across chunks; prompt version changed without eval; language detection wrong.
Fix: correct filters, re-embed changed chunks, fix chunking, adjust prompt with eval cases
(`tests/evals/`), add a "weak retrieval" response path.

### 5.2 Retrieval finds nothing
```sql
select l.id, l.status, l.content_hash,
       (select count(*) from lesson_chunks c where c.lesson_id = l.id) as chunks,
       (select max(embedding_model) from lesson_chunks c where c.lesson_id = l.id) as model
from lessons l where l.id = :lesson_id;
```
Causes: lesson `draft`; zero chunks (embedding job failed); model name differs from the
query embedder; vector dimension mismatch; missing pgvector index or wrong distance operator.

### 5.3 Slow or timing out
Causes: oversized context; provider latency; no streaming/async; retries stacking; DB vector
search without index. Verify `latency_ms` distribution in `llm_requests`, EXPLAIN on retrieval.

### 5.4 Cost spike
Verify `llm_requests` grouped by user/model/prompt_version; look for loops (retry storms), huge
histories, missing max tokens, caching not hitting.

### 5.5 Quota bypass / unsafe content
Check pre-call quota logic, safety pre-check, and that LLM output never drives access/billing.

---

## 6. Ingestion and Khmer text

### 6.1 Garbled or missing Khmer characters
Causes: wrong encoding on read; PDF extraction losing combining marks or reordering
subscripts; missing NFC normalization; font not embedded so OCR/extraction fails; zero-width
characters stripped or doubled; truncation by bytes/runes.
Verify: dump code points of a failing string (`[]rune` hex), compare before/after normalizer;
test with fixtures containing stacked consonants and numerals.

### 6.2 Duplicate lessons / chunks
Causes: `external_ref` or `content_hash` unstable (hash before normalization, includes
timestamps); upsert key wrong; run retried without transaction.

### 6.3 Documents skipped
Read `ingestion_run_items.message`; usual causes: unsupported structure, heading detection
failed, ambiguous chapter mapping. Fix the parser with a fixture; never guess mappings.

### 6.4 Lesson published but tutor can't see it
See 5.2; confirm the embedding job was enqueued and processed.

---

## 7. Database

### 7.1 Migration failed or partially applied
Check `schema_migrations` dirty flag; read the failing statement; non-transactional DDL
(e.g. `CREATE INDEX CONCURRENTLY`) cannot run in a transaction. Fix forward with a new
migration; never edit a merged migration.

### 7.2 Slow query
```sql
explain (analyze, buffers) <query>;
select relname, seq_scan, idx_scan from pg_stat_user_tables order by seq_scan desc limit 10;
```
Causes: missing FK index (rule SCH-DB-004), N+1 from the ORM, unbounded list endpoints,
function on indexed column, missing vector index.

### 7.3 Locks / deadlocks
```sql
select pid, state, wait_event_type, wait_event, now() - query_start as age, left(query,120)
from pg_stat_activity where state <> 'idle' order by age desc;
```
Causes: long transactions holding rows (LLM or HTTP call inside a transaction!), inconsistent
lock order, jobs updating the same rows. Fix: keep transactions short, never call external
providers inside them, consistent ordering.

### 7.4 Constraint violation in production
Usually a race that tests did not cover; confirm it is the intended guard (idempotency) and
handle the error as success for duplicates.

---

## 8. Background jobs and scheduler

Symptoms: jobs stuck, running twice, never retried, scheduler tasks missing.
Causes: worker down or wrong queue name; payload too large or schema changed between
deploys; non-idempotent handler retried; scheduler running on multiple instances without a
lock; visibility timeout shorter than job duration; poison message retried forever.
Verify: queue depth, retry counts, dead-letter, lock keys, job logs by job ID.
Fix: idempotent handlers, bounded retries with backoff, dead-letter handling and alert,
distributed lock for scheduler jobs.

---

## 9. Go runtime

- Data races: `go test -race ./...`; look for shared maps, captured loop vars, unsynchronized caches.
- Goroutine leaks: missing `ctx.Done()` handling, unclosed channels, response bodies not
  closed (`bodyclose`), tickers not stopped. Use `pprof` goroutine dump.
- Nil pointer: interface holding a nil pointer, missing constructor wiring in `main.go`,
  optional dependency not provided in tests.
- Context: using `context.Background()` inside request path loses cancellation/deadline;
  forgetting to pass `ctx` to DB/HTTP calls.
- Transactions: missing rollback on error path, using `db` instead of `tx` inside a tx.
- Time: `time.Now()` in logic (use clock), zone assumptions, DST-free but UTC vs local display.
- Error handling: swallowed errors, `errors.Is/As` on wrapped errors, `%w` missing.

---

## 10. Next.js and Base UI frontend

### 10.1 Hydration mismatch
Causes: date/number formatting differing server vs client (`Intl` locale/timezone), `window`
access during render, random IDs, Telegram SDK used on server, browser-only state in a Server
Component. Fix: move to client component after mount, fixed locale/timezone, dynamic import
with `ssr: false` for Telegram SDK.

### 10.2 Khmer text clipped or ugly
Causes: line-height under 1.6, `overflow: hidden` with tight height, letter-spacing,
uppercase transform, font fallback missing Khmer glyphs, `font-display` flash. Fix tokens in
`packages/ui`; test with stacked-diacritic fixtures.

### 10.3 Base UI dialogs/popovers misbehave (esp. in Telegram WebView)
Causes: portal container missing or z-index conflicts; focus trap fighting the WebView
viewport; `render` prop rendering a non-interactive element; styling via classes instead of
`data-*` state attributes. Verify in a narrow viewport and in Telegram on iOS and Android.

### 10.4 Stale data after mutation
Causes: Next.js cache not revalidated (tag/path), TanStack Query key mismatch, Server Action
not calling `revalidateTag`. Verify cache headers and query keys.

### 10.5 `'use client'` / bundle too large
Use the bundle analyzer; look for server-only libs imported in client files; dynamic import
heavy admin libs.

### 10.6 CORS / cookies in browser vs Mini App
Check credentials mode, `SameSite`, domain, and whether Route Handlers proxy the API.

---

## 11. Quick command cheatsheet

```bash
git log --oneline -20 -- <path>           # recent changes
git bisect start; git bisect bad; git bisect good <sha>
go test -race -count=1 ./internal/modules/billing/...
go test -run TestName -v ./path
go vet ./... && golangci-lint run
scholarscan scan --path internal/modules/payments
scholarscan explain SCH-PAY-004
pnpm -C web tsc --noEmit && pnpm -C web lint
pnpm -C web test && pnpm -C web playwright test
```
