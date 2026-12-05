import { ensureStubApi, expect, test } from './fixtures/e2e'

/**
 * Ask-the-tutor flow.
 *
 * The SSE Route Handler is stubbed at the browser boundary with a real
 * `text/event-stream` body (it is a same-origin fetch, so `page.route` can serve
 * it), which exercises the client streaming path end to end: typing indicator,
 * streamed Khmer Markdown, source links, quota and thumbs feedback.
 */
const QUESTION = 'តើសមីការ quadratic ដោះស្រាយដោយរបៀបណា?'

const SOURCES = [
  {
    lesson_id: 'lesson_1',
    lesson_title_km: 'សមីការ quadratic',
    lesson_title_en: 'Quadratic equations',
    section_id: null,
    score: 0.91,
  },
]

const ANSWER = {
  message_id: 'msg_1',
  answer_md: 'ដោះស្រាយដោយប្រើរូបមន្ត x = (-b ± √(b²-4ac)) / 2a។',
  answered_at: '2026-01-01T00:00:00Z',
  sources: SOURCES,
}

const SSE_BODY = [
  `data: ${JSON.stringify({ type: 'start', message_id: 'msg_1' })}`,
  '',
  `data: ${JSON.stringify({ type: 'delta', text: 'ដោះស្រាយដោយប្រើរូបមន្ត ' })}`,
  '',
  `data: ${JSON.stringify({ type: 'delta', text: 'x = (-b ± √(b²-4ac)) / 2a។' })}`,
  '',
  `data: ${JSON.stringify({ type: 'sources', sources: SOURCES })}`,
  '',
  `data: ${JSON.stringify({ type: 'done', answer: ANSWER })}`,
  '',
  '',
].join('\n')

test.beforeAll(async () => {
  await ensureStubApi()
})

test.beforeEach(async ({ signIn, page }) => {
  await signIn()

  await page.route('**/api/tutor/stream', async (route) => {
    const body = route.request().postDataJSON() as { question?: string }
    expect(body.question).toBe(QUESTION)

    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream; charset=utf-8' },
      body: SSE_BODY,
    })
  })
})

test.describe('ask tutor', () => {
  test('streams a Khmer answer with sources and per-message feedback', async ({ page }) => {
    await page.goto('/km/tutor')

    await page.getByLabel('សំណួររបស់អ្នក').fill(QUESTION)
    await page.getByRole('button', { name: 'ផ្ញើ' }).click()

    // Streamed answer is rendered as sanitized Markdown; Khmer arrives intact.
    await expect(page.getByRole('log')).toContainText('x = (-b ± √(b²-4ac)) / 2a។')

    // The source points back at the lesson the answer was grounded in. A citation only
    // knows the lesson id, so it goes through the lessons browser, which canonicalizes.
    await expect(page.getByRole('link', { name: 'សមីការ quadratic' })).toHaveAttribute(
      'href',
      '/km/lessons?lesson=lesson_1',
    )

    // Feedback is offered only for completed answers.
    await expect(page.getByRole('button', { name: 'មានប្រយោជន៍' })).toBeVisible()
  })

  test('shows the remaining daily quota and the upgrade path at the limit', async ({ page }) => {
    await page.goto('/km/tutor')

    // Entitlement from the stub: 2 questions a day, none used yet.
    await expect(page.getByText(/ក្នុង 2 សំណួរ/)).toBeVisible()

    // Spend both questions.
    await page.getByLabel('សំណួររបស់អ្នក').fill(QUESTION)
    await page.getByRole('button', { name: 'ផ្ញើ' }).click()
    await expect(page.getByRole('log')).toContainText('x = (-b ± √(b²-4ac)) / 2a។')

    await page.getByLabel('សំណួររបស់អ្នក').fill(`${QUESTION} ២`)
    await page.getByRole('button', { name: 'ផ្ញើ' }).click()
    await expect(page.getByRole('log')).toContainText('x = (-b ± √(b²-4ac)) / 2a។')

    // At the limit the composer locks and the upgrade path appears.
    await expect(page.getByRole('link', { name: 'ដំឡើងគម្រោង' })).toHaveAttribute(
      'href',
      '/km/subscription',
    )
    await expect(page.getByRole('button', { name: 'ផ្ញើ' })).toBeDisabled()
  })
})
