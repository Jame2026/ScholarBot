# ADR 0002 — GORM for data access (not sqlc)

- **Status:** Accepted
- **Date:** 2026-01-16
- **Deciders:** Backend

## Context

`ARCHITECTURE.md` requires picking **either** GORM **or** sqlc and never mixing
them. The schema is large (nine modules, ~35 tables) but almost all queries are
simple CRUD plus a handful of aggregate reads. The team is small, and schema
churn in the first year is expected as the lesson ingestion format settles.

Sqlc generates typed code from SQL and catches query errors at compile time; it
requires hand-managed SQL files and a code-generation step for every change.
GORM maps structs to tables with less ceremony but can hide N+1 queries and makes
complex SQL awkward.

## Decision

Use **GORM** exclusively, confined to module `repository.go` files.

- Repositories are the only code that touches `*gorm.DB`; services never do.
- Every SQL-heavy query (pgvector search, usage-counter increment, upsert) is
  written as explicit raw SQL inside a repository method, so the hot paths are
  still reviewable as SQL.
- Struct models carry `gorm:"column:..."` tags and a `TableName()` method so a
  rename cannot silently change a table.
- `TranslateError: true` is enabled so unique-constraint violations surface as
  typed errors that repositories convert into `apperrors`.

## Consequences

**Positive**

- New tables and fields need one migration plus a struct change; no codegen step
  in the edit loop.
- `db.InTx` plus a transaction-bound repository gives clean atomic multi-row
  writes without leaking transaction handles into services.
- Raw SQL remains available for pgvector, upserts and counters without a second
  data-access style in the codebase.

**Negative / risks**

- Preloading mistakes can cause N+1 queries. Mitigated by listing endpoints being
  written with explicit joins and reviewed against query counts.
- GORM's `Save` can overwrite columns unexpectedly; repositories use explicit
  `Updates(map[string]any{...})` instead, which also makes the intent at the call
  site.

## Alternatives considered

1. **sqlc** — rejected for velocity: the extra generation step and SQL-first
   workflow slow down schema iteration during the content-format discovery phase.
   Revisit if query complexity grows or correctness bugs trace to ORM behaviour.
2. **database/sql with hand-written scanning** — rejected: too much boilerplate
   for ~35 tables.
3. **Ent** — rejected: heavier schema-as-code model with a steeper learning curve
   and less control over the raw SQL that pgvector and upserts need.
