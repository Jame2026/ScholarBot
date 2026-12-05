import { test as base, expect, type BrowserContext } from '@playwright/test'

import { E2E_SESSION_COOKIE, E2E_SESSION_TOKEN, ensureStubApi } from './stub-api'

/**
 * Shared Playwright fixtures for the student app.
 *
 * Two things every spec needs and no spec should re-derive:
 *
 * 1. the stub API (started once per worker, and **never stopped mid-run** — every
 *    worker shares the one listening socket, so shutting it down in `afterAll`
 *    would 401 whichever worker was still running; the OS closes it when the
 *    runner exits);
 * 2. a signed-in browser context, whose cookie origin comes from the running
 *    suite's `baseURL` rather than a hard-coded port, so the suite can run on any
 *    free port without editing tests.
 */
export const test = base.extend<{ signIn: () => Promise<void> }>({
  signIn: async ({ context, baseURL }, use) => {
    await use(async () => {
      await signIn(context, baseURL)
    })
  },
})

export { expect }

/** Adds the session cookie the stub API accepts as a bearer token. */
export async function signIn(
  context: BrowserContext,
  baseURL: string | undefined,
): Promise<void> {
  await context.addCookies([
    {
      name: E2E_SESSION_COOKIE,
      value: E2E_SESSION_TOKEN,
      url: baseURL ?? 'http://127.0.0.1:3000',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
}

/** Starts the fake backend for this worker (idempotent, shared across workers). */
export { ensureStubApi }
