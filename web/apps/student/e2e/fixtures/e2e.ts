import { test as base, expect, type BrowserContext } from '@playwright/test'

import { E2E_SESSION_COOKIE, E2E_SESSION_TOKEN, ensureStubApi, resetStubApi } from './stub-api'

/** Test fixture with `signIn()`, which installs the stub session cookie. */
export const test = base.extend<{ signIn: () => Promise<void> }>({
  signIn: async ({ context, baseURL }, use) => {
    await use(async () => {
      await signIn(context, baseURL)
    })
  },
})

export { expect }

export async function signIn(context: BrowserContext, baseURL: string | undefined): Promise<void> {
  await context.addCookies([
    {
      name: E2E_SESSION_COOKIE,
      value: E2E_SESSION_TOKEN,
      url: baseURL ?? 'http://127.0.0.1:3001',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
}

/** Starts the stub API (once) and clears its state before every test in the file. */
export function useStubApi(): void {
  test.beforeAll(async () => {
    await ensureStubApi()
  })
  test.beforeEach(async () => {
    await resetStubApi()
  })
}

export { ensureStubApi }
