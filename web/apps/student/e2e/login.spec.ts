import { ensureStubApi, expect, test } from './fixtures/e2e'

/**
 * Login and session behaviour.
 *
 * The stub API stands in for the backend, so the assertions are about the
 * browser-facing contract: anonymous visitors are bounced by the proxy to
 * `/[locale]/login`, and a valid session cookie renders the authenticated shell.
 *
 * The Mini App handshake cannot complete outside Telegram (there is no `initData`),
 * which is exactly the browser fallback §8 requires — and the reason nothing is ever
 * written to `localStorage`.
 */
test.beforeAll(async () => {
  await ensureStubApi()
})

test.describe('login', () => {
  test('redirects anonymous visitors from the app shell to the login page', async ({ page }) => {
    await page.goto('/km/lessons')

    await expect(page).toHaveURL(/\/km\/login\?authRequired=1/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ScholarBot')
  })

  test('renders the authenticated app shell with a session cookie', async ({ page, signIn }) => {
    await signIn()
    await page.goto('/km/lessons')

    await expect(page.getByRole('heading', { level: 1, name: 'មេរៀន' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: /ម៉ឺនុយ|menu/i })).toBeVisible()
  })

  test('the Mini App entry renders in a browser and stores no token', async ({ page }) => {
    await page.goto('/km/tg/start')

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: 'មេរៀន' })).toBeVisible()

    // Outside Telegram there is no initData, so no credential may be persisted.
    const storedKeys = await page.evaluate(() => Object.keys(window.localStorage))
    expect(storedKeys.filter((key) => /token|session|auth/i.test(key))).toEqual([])
  })
})
