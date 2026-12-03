/**
 * Vitest setup for the admin app.
 *
 * Only global test plumbing lives here: DOM matchers, and a hard guard that fails
 * a test which accidentally touches the network. Every test in this app must run
 * without a backend, a payment provider or an LLM (CONVENTIONS.md §14).
 */
import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// Fail loudly instead of letting a stray fetch reach a real origin.
if (typeof globalThis.fetch === 'function') {
  globalThis.fetch = vi.fn(() => {
    throw new Error(
      'Unexpected network call in a unit test. Stub the module or use MSW instead.',
    );
  }) as unknown as typeof fetch;
}
