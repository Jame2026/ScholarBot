import { expect, test, useStubApi } from './fixtures/e2e'
import { E2E_LOGIN, E2E_STAFF_LOGIN, stubCalls } from './fixtures/stub-api'

useStubApi()

const formAlert = '[role="alert"]:not(#__next-route-announcer__)'

test.describe('login', () => {
  test('redirects anonymous visitors from the app shell to the login page', async ({ page }) => {
    await page.goto('/km/lessons')

    await expect(page).toHaveURL(/\/km\/login\?authRequired=1/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ScholarBot')
  })

  test('signs in with a phone number and password, never storing the token', async ({ page }) => {
    await page.goto('/km/login')
    await page.getByLabel('អ៊ីមែល ឬលេខទូរស័ព្ទ').fill(E2E_LOGIN.login)
    await page.getByLabel('ពាក្យសម្ងាត់').fill(E2E_LOGIN.password)
    await page.getByRole('button', { name: 'ចូល', exact: true }).click()

    await expect(page).toHaveURL(/\/km\/lessons$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('សួស្តី សុភា')

    const cookies = await page.context().cookies()
    expect(cookies.find((cookie) => cookie.name === 'sb_session')?.httpOnly).toBe(true)
    const storedKeys = await page.evaluate(() => Object.keys(window.localStorage))
    expect(storedKeys.filter((key) => /token|session|auth/i.test(key))).toEqual([])
  })

  test('sends staff to the admin zone they asked for, with no student session', async ({ page }) => {
    // The admin app is its own zone; here it is stood in for at the browser.
    let adminLogin: unknown = null
    await page.route('**/admin/api/auth/login', async (route) => {
      adminLogin = route.request().postDataJSON()
      await route.fulfill({ status: 200, json: { ok: true, redirectTo: '/' } })
    })
    await page.route('**/admin/orders**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Admin orders</h1>' }),
    )

    await page.goto('/km/login?next=%2Fadmin%2Forders')
    await page.getByLabel('អ៊ីមែល ឬលេខទូរស័ព្ទ').fill(E2E_STAFF_LOGIN.login)
    await page.getByLabel('ពាក្យសម្ងាត់').fill(E2E_STAFF_LOGIN.password)
    await page.getByRole('button', { name: 'ចូល', exact: true }).click()

    await expect(page).toHaveURL(/\/admin\/orders$/)
    expect(adminLogin).toEqual({ login: E2E_STAFF_LOGIN.login, password: E2E_STAFF_LOGIN.password })
    const cookies = await page.context().cookies()
    expect(cookies.some((cookie) => cookie.name === 'sb_session')).toBe(false)
    // The token issued while checking the role is revoked, not left behind.
    expect(await stubCalls()).toContain('logout staff')
  })

  test('shows a localized error for a wrong password', async ({ page }) => {
    await page.goto('/km/login')
    await page.getByLabel('អ៊ីមែល ឬលេខទូរស័ព្ទ').fill(E2E_LOGIN.login)
    await page.getByLabel('ពាក្យសម្ងាត់').fill('wrong-password')
    await page.getByRole('button', { name: 'ចូល', exact: true }).click()

    await expect(page.locator(formAlert)).toContainText('មិនត្រឹមត្រូវ')
    await expect(page).toHaveURL(/\/km\/login/)
  })

  test('the Mini App entry renders in a browser and stores no token', async ({ page }) => {
    await page.goto('/km/tg/start')

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: 'មេរៀន' })).toBeVisible()

    const storedKeys = await page.evaluate(() => Object.keys(window.localStorage))
    expect(storedKeys.filter((key) => /token|session|auth/i.test(key))).toEqual([])
  })
})
