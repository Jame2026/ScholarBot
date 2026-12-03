# ScholarBot — tests and evaluation suite

## Layout

| Path | Purpose | When it runs |
|---|---|---|
| `internal/**/*_test.go` | Unit tests next to the code: services, parsers, Khmer helpers, money, state machines. | Every commit, `make test` |
| `tests/integration/` | Real PostgreSQL via testcontainers; repositories and migrations. | `make test-integration` (needs Docker) |
| `tests/evals/` | Khmer Q&A quality cases for the tutor; requires a real model. | `make test-evals` (never in unit CI) |

## Rules (from `CONVENTIONS.md` §14)

- Table-driven tests with `t.Run`; names describe the behaviour
  (`TestBillingService_Activate_IsIdempotent`).
- **Services are tested with fakes; repositories with a real database.** Never
  mock a database and never hit a real provider in a unit test.
- Provider adapters are tested against recorded fixtures.
- Required coverage: webhook idempotency, subscription state transitions,
  entitlement checks, quota enforcement, Khmer text handling.
- Every bug fix ships with a regression test.

## Why the fakes are hand-written

The billing, payments, ingestion and AI service tests use in-memory fake
repositories (`fake_repository_test.go`) instead of a mocking framework. A fake
repository also enforces the constraints the real schema enforces — a unique live
subscription per user, unique provider references, unique webhook event ids — so a
service test fails when the service would violate a real constraint. Mock
expectations would not catch that.

## Evaluation cases

`tests/evals/` holds a fixed set of Khmer questions per subject with expected
grounding and refusal behaviour. A prompt or model change must include eval
results in the PR, because Khmer answer quality cannot be judged from unit tests.
