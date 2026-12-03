import { expect, test } from '@playwright/test'

/**
 * Lesson reading (no live backend).
 *
 * Catalog responses are stubbed with the documented envelope shape, then the test
 * asserts the reader's real requirements: sections render in order, Khmer text is
 * intact, progress is kept locally, and the large-text switch works.
 */
const LESSON_ID = 'lesson_1'

const SECTIONS = [
  {
    public_id: 's3',
    kind: 'summary',
    title_km: 'សេចក្តីសង្ខេប',
    title_en: 'Summary',
    body_md: 'សេចក្តីសង្ខេបនៃមេរៀន។',
    sort_order: 3,
  },
  {
    public_id: 's1',
    kind: 'text',
    title_km: 'ការណែនាំ',
    title_en: 'Introduction',
    body_md: 'ខ្លឹមសារមេរៀនអំពីសមីការ។',
    sort_order: 1,
  },
  {
    public_id: 's2',
    kind: 'exercise',
    title_km: 'លំហាត់',
    title_en: 'Exercise',
    body_md: 'ចូរដោះស្រាយលំហាត់ខាងក្រោម។',
    sort_order: 2,
  },
]

test.describe('lesson reading', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().addCookies([
      {
        name: 'sb_session',
        value: 'test-session',
        domain: '127.0.0.1',
        path: '/',
        httpOnly: true,
      },
    ])

    await page.route('**/api/v1/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            user: {
              public_id: 'user_1',
              telegram_id: null,
              telegram_username: null,
              first_name: 'សុភា',
              last_name: null,
              language: 'km',
              role: 'student',
              grade_id: null,
              created_at: '2026-01-01T00:00:00Z',
            },
            entitlements: {},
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
        }),
      })
    })

    await page.route(`**/api/v1/lessons/${LESSON_ID}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            public_id: LESSON_ID,
            chapter_id: 'chapter_1',
            subject_id: 'subject_1',
            grade_id: 'grade_12',
            title_km: 'សមីការ quadratic',
            title_en: 'Quadratic equations',
            status: 'published',
            estimated_minutes: 15,
            sort_order: 1,
            published_at: '2026-01-01T00:00:00Z',
            sections: SECTIONS,
            progress: null,
          },
        }),
      })
    })

    await page.route('**/api/v1/subjects**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              public_id: 'subject_1',
              grade_id: 'grade_12',
              code: 'MATH',
              name_km: 'គណិតវិទ្យា',
              name_en: 'Mathematics',
              icon: null,
              sort_order: 1,
            },
          ],
        }),
      })
    })

    await page.route('**/api/v1/chapters**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              public_id: 'chapter_1',
              subject_id: 'subject_1',
              title_km: 'ជំពូកទី១',
              title_en: 'Chapter 1',
              sort_order: 1,
              lesson_count: 1,
            },
          ],
        }),
      })
    })
  })

  test('renders sections in curriculum order and keeps Khmer text intact', async ({ page }) => {
    await page.goto(`/km/lessons/${LESSON_ID}`)

    await expect(page.getByRole('heading', { level: 1, name: 'សមីការ quadratic' })).toBeVisible()

    const kinds = await page
      .locator('[data-section-kind]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-section-kind')))

    expect(kinds).toEqual(['text', 'exercise', 'summary'])
    await expect(page.getByText('ខ្លឹមសារមេរៀនអំពីសមីការ។')).toBeVisible()
  })

  test('saves reading progress locally and toggles large text', async ({ page }) => {
    await page.goto(`/km/lessons/${LESSON_ID}`)

    await page.getByRole('switch').click()
    await expect(page.locator('[data-reader-root] > div.reader-large-text')).toHaveCount(1)

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.getByRole('progressbar', { name: /ដំណើរការ|progress/i })).toBeVisible()

    const progressKeys = await page.evaluate(() =>
      Object.keys(window.localStorage).filter((key) => key.startsWith('scholarbot:reading-progress:')),
    )
    expect(progressKeys).toContain(`scholarbot:reading-progress:${LESSON_ID}`)
  })
})
