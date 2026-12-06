import { expect, test, useStubApi } from './fixtures/e2e'
import { stubCalls } from './fixtures/stub-api'

useStubApi()

const LESSON_URL = '/km/lessons/2/7/42'

test.beforeEach(async ({ signIn }) => {
  await signIn()
})

test.describe('lesson library', () => {
  test('lists subjects and the curriculum, and navigates bottom tabs', async ({ page }) => {
    await page.goto('/km/lessons')

    await expect(page.getByRole('heading', { level: 1 })).toContainText('សួស្តី សុភា')
    await expect(page.getByRole('link', { name: 'គណិតវិទ្យា' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('link', { name: /សមីការ quadratic/ })).toHaveAttribute('href', LESSON_URL)
    await expect(page.getByRole('link', { name: /កន្សោមពិជគណិត/ })).toBeVisible()

    await page.getByRole('link', { name: 'រូបវិទ្យា' }).click()
    await expect(page).toHaveURL(/\?subject=3$/)
    await expect(page.getByRole('link', { name: 'រូបវិទ្យា' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('link', { name: /សមីការ quadratic/ })).toHaveCount(0)
  })

  test('canonicalizes a bare lesson id from a tutor citation', async ({ page }) => {
    await page.goto('/km/lessons?lesson=42')

    await expect(page).toHaveURL(new RegExp(`${LESSON_URL}$`))
  })
})

test.describe('lesson reader', () => {
  test('renders numbered sections in order and links the exercise to the tutor', async ({ page }) => {
    await page.goto(LESSON_URL)

    await expect(page.getByRole('heading', { level: 1, name: 'សមីការ quadratic' })).toBeVisible()
    const kinds = await page
      .locator('[data-section-kind]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-section-kind')))
    expect(kinds).toEqual(['text', 'exercise', 'summary'])

    const ask = page.getByRole('link', { name: 'សួរគ្រូ AI អំពីលំហាត់នេះ' })
    await expect(ask).toHaveAttribute('href', /\/km\/tutor\?q=.+&subject=2$/)
  })

  test('toggles large text', async ({ page }) => {
    await page.goto(LESSON_URL)

    await page.getByRole('button', { name: 'អក្សរធំ' }).click()
    await expect(page.getByRole('button', { name: 'អក្សរធំ' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-reader-root].reader-large-text')).toHaveCount(1)
  })

  test('records the open, marks the lesson done once, and shows it in the library', async ({ page }) => {
    await page.goto(LESSON_URL)
    await expect.poll(stubCalls).toContain('open 42')

    await page.getByRole('button', { name: 'សម្គាល់ថាបានបញ្ចប់' }).click()
    await expect(page.getByRole('status')).toContainText('អ្នកបានបញ្ចប់មេរៀននេះហើយ')

    expect((await stubCalls()).filter((call) => call === 'complete 42')).toHaveLength(1)

    await page.goto('/km/lessons')
    await expect(page.getByRole('link', { name: /សមីការ quadratic/ })).toContainText('បានបញ្ចប់')
  })

  test('an opened, unfinished lesson becomes the continue card', async ({ page }) => {
    await page.goto('/km/lessons/2/7/43')
    await expect.poll(stubCalls).toContain('open 43')

    await page.goto('/km/lessons')
    const card = page.getByRole('region', { name: 'បន្តអាន' })
    await expect(card).toContainText('កន្សោមពិជគណិត')
    await expect(card.getByRole('link')).toHaveAttribute('href', '/km/lessons/2/7/43')
  })
})
