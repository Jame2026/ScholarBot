---
name: scholarbot-debug
description: Systematic debugging and root-cause analysis for the ScholarBot project (Go API, Next.js + Base UI frontend, PostgreSQL, Redis jobs, Telegram bot/channel, payment gateway, LLM tutor, Khmer lesson ingestion). Use this skill whenever the user or an automation run reports a bug, error, failing test, stack trace, wrong behavior, flaky test, slow request, stuck job, missing data, or says "why is this happening", "figure out", "investigate", "diagnose", "debug", "it doesn't work", "payment paid but not active", "bot not replying", "Khmer text broken", or "LLM answer is wrong", even if they do not use the word debug. Also use it after a scholarscan finding or CI failure whose cause is unclear.
---

# ScholarBot Debug and Root-Cause Skill

Goal: find the **real cause**, fix it in the **right layer**, and prove it with a test.
Do not guess-and-patch. Do not stop at the symptom.

## 0. Before anything else

1. Read `ARCHITECTURE.md` (and `FRONTEND_ARCHITECTURE.md` for UI bugs) for the module involved,
   and the matching sections of `CONVENTIONS.md`.
2. Locate the failing path on the **layer map**:

```
Telegram update / HTTP request / webhook / scheduled job
  → handler/controller → service → repository → PostgreSQL
                              └→ adapter → external provider (payment | LLM | Telegram)
Ingestion: source doc → parser → normalizer → mapper → repository → embeddings job
Frontend: route (server component) → feature component → api-client → backend
```

3. Safety rules (always):
   - Never call real payment or LLM providers while debugging; use fakes, sandbox, or recorded fixtures.
   - Never print, log, or paste secrets, tokens, bot tokens, or payment payloads.
   - Never modify production data. Propose SQL fixes as a reviewed migration or admin action.
   - Do not touch payment, subscription-state, or access-control logic until the cause is
     proven by evidence, then add tests with the fix.
   - Treat student messages and personal data as sensitive; avoid copying them into reports.

## 1. Define the symptom precisely

Write down (ask the user only for what you cannot find yourself):
- **Expected** vs **actual** behavior, in one sentence each.
- **Where**: surface (bot, Mini App, admin, API, job), module, environment.
- **Scope**: one user / some / all; always / sometimes; since when; what changed recently.
- **Identifiers** to trace with: `request_id`, `telegram_update_id`, `order public_id`,
  `subscription public_id`, `ingestion_run id`, `llm_requests.id`, job ID.

## 2. Reproduce

- Prefer a **failing automated test** that captures the symptom (unit, integration with
  testcontainers, or Playwright). A bug without a failing test is not understood yet.
- If it cannot be reproduced, say so explicitly and list the evidence still needed
  (logs for which IDs, which DB rows, which config). Do not invent a cause.

## 3. Gather evidence (cheapest first)

1. Read the code path end to end; do not trust names, trust behavior.
2. `git log -p -- <path>` and `git blame` for recent changes; use `git bisect` when "it worked before".
3. Logs filtered by the identifiers above (structured `slog` fields).
4. Database state (read-only queries, see `references/playbooks.md`).
5. Run `scholarscan scan --path <module>` if available: findings often point at the cause
   (missing idempotency, direct `time.Now()`, ignored errors, float money).
6. Run targeted tests with `-race` and `-count=1` for Go (from `backend/`): `go test -race -count=1 ./internal/modules/<m>/...`
7. For frontend: reproduce in the browser at a mobile viewport and in a Telegram-WebView-sized
   viewport; check server vs client rendering and network calls.

## 4. Form and test hypotheses

- List 2 to 4 hypotheses, ranked by likelihood and by cost to verify.
- For each: what you would observe if true, and the quickest check.
- Change **one variable at a time**. Add temporary logging or assertions, then remove them.
- Distinguish **symptom, trigger, and root cause** (ask "why?" until you reach something
  you can change in code, config, data, or process).
- Look for the common ScholarBot failure classes first (full list in
  `references/playbooks.md`): idempotency gaps, missing signature/amount checks, state
  transitions outside `billing.Service`, clock/timezone issues (UTC vs Asia/Phnom_Penh),
  Khmer normalization/truncation, stale embeddings or unpublished lessons, queue retries and
  duplicates, transaction scope, context cancellation, cache invalidation, N+1 and missing FK
  indexes, hydration and client/server boundary mistakes.

## 5. Fix

- Fix the root cause in the layer that owns the rule (conventions: services own business
  rules, repositories own SQL, adapters own provider quirks, handlers stay thin).
- Smallest safe change; no unrelated refactors.
- Add a **regression test** that fails before and passes after. For data issues, add a
  migration or a reviewed admin/backfill job, idempotent and reversible where possible.
- Run `make lint test` in `backend/` (and `scholarscan scan --diff origin/main` if available). Fix new
  findings; do not suppress to get green.
- Consider the blast radius: other callers, retries, in-flight jobs, existing bad data that the
  bug already produced (needs a backfill or repair plan).

## 6. Report (use this exact structure)

```
## Debug report: <short title>
**Symptom:** expected vs actual
**Impact / scope:** who and what is affected
**Root cause:** one or two sentences, with file:line references
**Evidence:** logs, rows, test output, commits (redacted)
**Fix:** what changed and why this layer
**Tests:** added/updated, how to run
**Risk / rollout:** migrations, config, backfill, monitoring to watch
**Follow-ups:** related weaknesses, missing alerts, missing rules for scholarscan
**Confidence:** high | medium | low, and what would raise it
```

If the cause is not proven, report **hypotheses with evidence for and against**, the next
checks, and clearly say it is unresolved. Never present a guess as a finding.

## 7. Leave the project better

- If the bug class could be caught statically, propose a new `scholarscan` rule
  (ID, rationale, fixture) in the report.
- If it was hard to diagnose, propose a log field, metric, or alert that would have made it
  obvious.
- If a convention was unclear or missing, propose the `CONVENTIONS.md` change.

## References

- `references/playbooks.md`: symptom-driven playbooks for payments, subscriptions, Telegram,
  Mini App auth, LLM and retrieval, ingestion and Khmer text, database, jobs, Go runtime, and
  Next.js / Base UI. Read the section matching the symptom before investigating.
