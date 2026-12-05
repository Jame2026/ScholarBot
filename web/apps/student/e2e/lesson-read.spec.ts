import { ensureStubApi, expect, test } from './fixtures/e2e'

/**
 * Lesson reading.
 *
 * The stub API serves a lesson whose sections arrive out of order and contain Khmer
 * text, so this test pins the reader's real requirements: sections render in
 * `sort_order`, Khmer survives unchanged, progress persists locally and the large-text
 * switch works.
 *
 * Reader URLs are canonical (`/[subjectId]/[chapterId]/[lessonId]`) so the breadcrumb
 * needs no lookup; a bare lesson id is canonicalized by the lessons browser.
 */
const LESSON_URL = '/km/lessons/subject_1/chapter_1/lesson_1'

test.beforeAll(async () => {
  await ensureStubApi()
})

test.beforeEach(async ({ signIn }) => {
  await signIn()
})

test.describe('lesson reading', () => {
  test('renders sections in curriculum order and keeps Khmer text intact', async ({ page }) => {
    await page.goto(LESSON_URL)

    await expect(page.getByRole('heading', { level: 1, name: 'សមីការ quadratic' })).toBeVisible()

    const kinds = await page
      .locator('[data-section-kind]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-section-kind')))

    expect(kinds).toEqual(['text', 'exercise', 'summary'])
    await expect(page.getByText('ខ្លឹមសារមេរៀនអំពីសមីការ។')).toBeVisible()
  })

  test('saves reading progress locally and toggles large text', async ({ page }) => {
    await page.goto(LESSON_URL)

    await page.getByRole('switch').click()
    await expect(page.locator('[data-reader-root] > div.reader-large-text')).toHaveCount(1)

    // Scroll to the end so the progress store records completion.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.getByRole('progressbar')).toBeVisible()

    const progressKeys = await page.evaluate(() =>
      Object.keys(window.localStorage).filter((key) =>
        key.startsWith('scholarbot:reading-progress:'),
      ),
    )
    expect(progressKeys).toContain('scholarbot:reading-progress:lesson_1')
  })

  test('canonicalizes a bare lesson id and navigates grade → subject → chapter → lesson', async ({
    page,
  }) => {
    // A tutor citation or `startapp=lesson_…` deep link only knows the id.
    await page.goto('/km/lessons?lesson=lesson_1')
    await expect(page).toHaveURL(new RegExp(`${LESSON_URL}$`))

    await page.goto('/km/lessons')
    await page.getByRole('link', { name: 'ថ្នាក់ទី១២' }).click()
    await page.getByRole('link', { name: 'គណិតវិទ្យា' }).click()
    await page.getByRole('link', { name: 'ជំពូកទី១' }).click()
    await page.getByRole('link', { name: 'សមីការ quadratic' }).click()

    await expect(page).toHaveURL(new RegExp(`${LESSON_URL}$`))
  })
})
