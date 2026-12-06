import { expect, test, useStubApi } from './fixtures/e2e'
import { stubCalls } from './fixtures/stub-api'

useStubApi()

test.beforeEach(async ({ signIn }) => {
  await signIn()
})

test.describe('my progress', () => {
  test('shows overall and per-subject progress after finishing a lesson', async ({ page }) => {
    await page.goto('/km/lessons/2/7/42')
    await page.getByRole('button', { name: 'សម្គាល់ថាបានបញ្ចប់' }).click()
    await expect(page.getByRole('status')).toBeVisible()

    await page.goto('/km/progress')
    await expect(page.getByRole('heading', { level: 1, name: 'វឌ្ឍនភាពរបស់ខ្ញុំ' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /វឌ្ឍនភាពសរុប · ៥០%|50%/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /គណិតវិទ្យា/ })).toContainText(/១\/២|1\/2/)
  })

  test('shares the lesson being read to Telegram', async ({ page }) => {
    await page.goto('/km/lessons/2/7/43')
    await expect.poll(stubCalls).toContain('open 43')

    await page.goto('/km/progress')
    const share = page.getByRole('link', { name: 'ចែករំលែកមេរៀនទៅ Telegram' })
    const href = await share.getAttribute('href')
    expect(href).toMatch(/^https:\/\/t\.me\/share\/url\?url=/)
    expect(decodeURIComponent(href ?? '')).toContain('/km/lessons/2/7/43')
    expect(decodeURIComponent(href ?? '')).toContain('កន្សោមពិជគណិត')
  })

  test('is reachable from the main navigation', async ({ page }) => {
    await page.goto('/km/lessons')
    await page.getByRole('link', { name: 'វឌ្ឍនភាព' }).filter({ visible: true }).first().click()

    await expect(page).toHaveURL(/\/km\/progress$/)
  })
})
