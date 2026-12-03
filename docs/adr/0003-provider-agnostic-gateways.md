# ADR 0003 — Provider-agnostic payment and LLM gateways

- **Status:** Accepted
- **Date:** 2026-01-18
- **Deciders:** Backend, Product

## Context

Two integrations are both volatile and commercially sensitive:

1. **Payments** — Cambodian students pay with local methods (Bakong KHQR, bank
   gateways, cards). Providers change APIs, fees and availability, and the
   product must be able to add or drop one quickly.
2. **LLM** — Khmer quality varies significantly between models and vendors.
   Model choice will change repeatedly, and each change must be measurable.

If provider SDK types leak into services, every provider change becomes a
cross-cutting refactor.

## Decision

Put both integrations behind narrow internal interfaces, with every provider SDK
confined to an `adapters/` package.

**Payments:** `payments.Gateway` with
`CreateCharge`, `GetCharge`, `VerifyWebhook`, `Refund`. Adapters live in
`internal/modules/payments/adapters/<provider>/`. A `GatewayRegistry` resolves the
configured provider by name; the enabled provider list is environment
configuration, so adding a provider means adding an adapter plus config.

**LLM:** `ai.LLMClient` and `ai.Embedder` interfaces. Adapters live in
`internal/modules/ai` (an OpenAI-compatible wire adapter, selectable per
deployment). Prompts are versioned files under `prompts/`, and every call records
`prompt_version`, tokens, cost and latency.

Tests use the fake gateway and `ai.FakeClient`; real providers are only called by
the separate eval job.

## Consequences

**Positive**

- Swapping the LLM vendor is a config change plus an eval run, not a refactor.
- Payment rules stay in one place: amounts are always verified against the order
  before activation, and refunds are validated against the captured amount.
- The provider surface that can leak PII or secrets is tiny and auditable.

**Negative / risks**

- The internal interface only exposes what all providers support; a provider's
  unique feature may need an interface extension (and a conversation about
  whether it is worth it).
- Webhook verification is provider-specific and is the most error-prone part of
  each adapter. Each adapter has fixture-based tests for signature validation and
  amount parsing.
- The OpenAI-compatible adapter assumes the wire format is close enough across
  vendors; a materially different API needs its own adapter, which is expected.

## Alternatives considered

1. **Use provider SDKs directly in services** — rejected: leaks vendor types and
   makes testing require network fakes.
2. **A generic payment orchestration library** — rejected: Cambodian KHQR flows
   and webhook semantics are not well covered, and a library would add an opaque
   dependency at the most sensitive point of the product.
3. **One LLM vendor, called directly** — rejected: Khmer model quality is still
   moving quickly; locking in early would be a product risk.
