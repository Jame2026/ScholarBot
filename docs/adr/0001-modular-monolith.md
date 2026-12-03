# ADR 0001 — Modular monolith in Go with one repository, five processes

- **Status:** Accepted
- **Date:** 2026-01-15
- **Deciders:** Backend, Platform

## Context

ScholarBot serves Cambodian high-school students through Telegram, with a web
Mini App and a staff dashboard as secondary surfaces. The team is small and must
ship a content catalog, subscriptions and payments, a Telegram bot, and an
LLM tutor. The workload is modest and bursty: webhook traffic is light, while
ingestion and LLM calls are slow and must never block a request.

Two extremes were considered. **Microservices** would isolate failures and scale
LLM work independently, but add deployment, tracing, schema-ownership and
transactional pain that a small team cannot absorb. **A single process** would be
simplest to deploy but force slow work (ingestion, embeddings, model calls) into
request paths or ad-hoc goroutines without durable retries.

## Decision

Build a **modular monolith**: one Go module, one database, one Docker image, but
five entrypoints (`cmd/api`, `cmd/bot`, `cmd/worker`, `cmd/scheduler`,
`cmd/migrate`) that share `internal/` and a queue.

- Modules (`identity`, `catalog`, `ingestion`, `billing`, `payments`, `telegram`,
  `ai`, `notifications`, `admin`) own their tables; cross-module calls go through
  service interfaces only.
- Slow work is queued (`platform/queue`) and executed by `cmd/worker`.
- Time-based work runs in `cmd/scheduler` with idempotent tasks.
- `cmd/migrate` runs migrations as a separate pre-deploy step.

## Consequences

**Positive**

- One transaction boundary is available where it matters (order → payment →
  subscription activation), so a paid order can never activate without a matching
  payment row.
- A developer runs the whole product locally with one `go run ./cmd/api` plus a
  worker.
- Scaling is coarse-grained: add `api` replicas for traffic, `worker` replicas for
  queue depth, and keep the scheduler single-instance behind a lock.

**Negative / risks**

- A single deployment unit means a bad migration affects every process; mitigated
  by running migrations separately and supporting rollback.
- Module boundaries are conventions, not enforcement. Reviewed in PRs; the
  `internal/modules/*` layout and interface-only cross-module calls are the rule.
- If LLM volume grows by orders of magnitude, extraction into a separate service
  is the escape hatch — the `ai` module already sits behind interfaces.

## Alternatives considered

1. **Microservices per module** — rejected: operational cost exceeds the benefit
   at the current scale.
2. **Single process with in-process worker goroutines** — rejected: no durable
   retries, and a deploy drops in-flight LLM calls and payment events.
3. **Serverless functions per webhook** — rejected: cold starts and connection
   pooling make webhook latency unpredictable, and local development becomes
   awkward.
