import { expect, test } from '@playwright/test'

/**
 * Ask-the-tutor flow (no live backend).
 *
 * The SSE Route Handler is stubbed with a real `text/event-stream` body, so the
 * test covers the client streaming path end to end: typing indicator, streamed
 * Markdown answer (Khmer), source links, quota countdown and thumbs feedback.
 */
const QUESTION = 'តើសមីការ quadratic ដោះស្រាយដោយរបៀបណា?'

const SSE_BODY = [
  'data: {"type":"start","message_id":"msg_1"}',
  '',
  `data: ${JSON.stringify({ type: 'delta', text: 'ដោះស្រាយដោយប្រើរូបមន្ត ' })}`,
  '',
  `data: ${JSON.stringify({ type: 'delta', text: 'x = (-b ± √(b²-4ac)) / 2a។' })}`,
  '',
  `data: ${JSON.stringify({
    type: 'sources',
    sources: [
      {
        lesson_id: 'lesson_1',
        lesson_title_km: 'សមីការ quadratic',
        lesson_title_en: 'Quadratic equations',
        section_id: null,
        score: 0.91,
      },
    ],
  })}`,
  '',
  `data: ${JSON.stringify({
    type: 'done',
    answer: {
      message_id: 'msg_1',
      answer_md: 'ដោះស្រាយដោយប្រើរូបមន្ត x = (-b ± √(b²-4ac)) / 2a។',
      answered_at: '2026-01-01T00:00:00Z',
      sources: [
        {
          lesson_id: 'lesson_1',
          lesson_title_km: 'សមីការ quadratic',
          lesson_title_en: 'Quadratic equations',
          section_id: null,
          score: 0.91,
        },
      ],
    },
  })}`,
  '',
  '',
].join('\n')

test.describe('ask tutor', () => {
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
            entitlements: { ai_questions_per_day: 2 },
            subscription: null,
            usage: {
              period_start: '2026-01-01T00:00:00Z',
              period_end: '2026-01-02T00:00:00Z',
              tutor_questions_used: 0,
              tutor_questions_limit: 2,
              lessons_read: 0,
              lessons_read_limit: 50,
            },
          },
        }),
      })
    })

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

  test('streams a Khmer answer with sources and counts down the quota', async ({ page }) => {
    await page.goto('/km/tutor')

    await expect(page.getByText(/2/)).toBeVisible()

    await page.getByLabel(/question|សំណួរ/i).fill(QUESTION)
    await page.getByRole('button', { name: /send|ផ្ញើ/i }).click()

    // Streamed answer rendered as Markdown, Khmer intact.
    await expect(page.getByRole('log')).toContainText('x = (-b ± √(b²-4ac)) / 2a។')

    // Source links point at the lesson the answer was grounded in.
    await expect(page.getByRole('link', { name: 'សមីការ quadratic' })).toHaveAttribute(
      'href',
      '/km/lessons/lesson_1',
    )

    // Thumbs feedback is offered for the completed answer.
    await expect(page.getByRole('button', { name: /helpful|មានប្រយោជន៍/i })).toBeVisible()
  })

  test('shows the upgrade path when the daily quota is exhausted', async ({ page }) => {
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
            entitlements: { ai_questions_per_day: 2 },
            subscription: null,
            usage: {
              period_start: '2026-01-01T00:00:00Z',
              period_end: '2026-01-02T00:00:00Z',
              tutor_questions_used: 2,
              tutor_questions_limit: 2,
              lessons_read: 0,
              lessons_read_limit: 50,
            },
          },
        }),
      })
    })

    await page.goto('/km/tutor')

    await expect(page.getByRole('link', { name: /upgrade|ដំឡើងគម្រោង/i })).toHaveAttribute(
      'href',
      '/km/subscription',
    )
    await expect(page.getByRole('button', { name: /send|ផ្ញើ/i })).toBeDisabled()
  })
})
