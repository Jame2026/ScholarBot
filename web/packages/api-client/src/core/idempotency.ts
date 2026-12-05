/**
 * Idempotency keys for retryable mutations.
 *
 * Creating an order (and any future payment mutation) must be safe to retry: a
 * flaky network that replays a POST would otherwise charge a student twice. The
 * backend dedupes on `Idempotency-Key` (CONVENTIONS.md §5), so the client
 * generates one key per logical operation and reuses it for every retry of that
 * operation.
 */

/** Request header the backend dedupes on. */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key'

/**
 * Generate a fresh idempotency key.
 *
 * Uses `crypto.randomUUID` when the runtime has it (browsers, Node 19+, jsdom
 * shims) and falls back to a timestamp/random pair so a locked-down WebView
 * cannot break checkout.
 */
export function createIdempotencyKey(prefix = 'idem'): string {
  const cryptoImpl = globalThis.crypto

  if (typeof cryptoImpl?.randomUUID === 'function') {
    return `${prefix}-${cryptoImpl.randomUUID()}`
  }

  const random = Math.random().toString(36).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${random}`
}

/**
 * Return headers with an `Idempotency-Key` attached.
 *
 * A caller-supplied key wins (a Server Action that already generated one keeps
 * it across its own retries); otherwise one is generated. Input headers are not
 * mutated.
 */
export function withIdempotencyKey(
  headers: Record<string, string> = {},
  key: string = createIdempotencyKey(),
): Record<string, string> {
  return { ...headers, [IDEMPOTENCY_HEADER]: key }
}
