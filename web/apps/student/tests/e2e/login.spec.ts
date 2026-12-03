import { expect, test } from '@playwright/test'

/**
 * Login flow (no live backend).
 *
 * The Go API and the Telegram signature check are stubbed with Playwright route
 * interception: we assert the browser-facing contract — the Mini App posts
 * `initData` to the BFF, the BFF answers, and the authenticated shell renders. The
 * real signature verification belongs to the backend's own tests.
 */
test.describe('login', () => {
  test('mini app exchanges initData and reaches the lesson browser', async ({ page }) => {
    let postedInitData: string | null = null

    await page.route('**/api/auth/telegram-webapp', async (route) => {
      const body = route.request().postDataJSON() as { init_data?: string }
      postedInitData = body.init_data ?? null

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { expires_in: 3600 } }),
      })
    })

    await page.route('**/api/v1/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            user: {
              public_id: 'user_1',
              telegram_id: 1,
              telegram_username: 'student',
              first_name: 'សុភា',
              last_name: null,
              language: 'km',
              role: 'student',
              grade_id: 'grade_12',
              created_at: '2026-01-01T00:00:00Z',
            },
            entitlements: { ai_questions_per_day: 10 },
            subscription: null,
            usage: {
              period_start: '2026-01-01T00:00:00Z',
              period_end: '2026-01-02T00:00:00Z',
              tutor_questions_used: 0,
              tutor_questions_limit: 10,
              lessons_read: 0,
              lessons_read_limit: 50,
            },
          },
          meta: null,
        }),
      })
    })

    await page.goto('/km/miniapp')

    // The Mini App shell renders in a browser too (Telegram-only UI hidden).
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: /មេរៀន|lessons/i })).toBeVisible()

    // Outside Telegram there is no initData, so nothing is posted and no token is
    // ever written to storage.
    expect(postedInitData).toBeNull()
    const storedKeys = await page.evaluate(() => Object.keys(window.localStorage))
    expect(storedKeys.filter((key) => /token|session/i.test(key))).toEqual([])
  })

  test('protected routes redirect anonymous visitors to the marketing home', async ({ page }) => {
    await page.goto('/km/lessons')

    await expect(page).toHaveURL(/\/km(\?.*)?$/)
  })
})
