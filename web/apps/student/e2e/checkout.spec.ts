import { expect, test, useStubApi } from './fixtures/e2e'
import { E2E_ORDER_ID, E2E_QR_PAYLOAD } from './fixtures/stub-api'

useStubApi()

test.beforeEach(async ({ signIn }) => {
  await signIn()
})

test.describe('plans and KHQR checkout', () => {
  test('starts a KHQR order and settles it only when the backend says paid', async ({ page }) => {
    await page.goto('/km/subscription')

    await expect(page.getByRole('heading', { level: 1, name: 'គម្រោង' })).toBeVisible()
    await page.getByRole('button', { name: /បង់តាម KHQR · ប្រចាំខែ/ }).click()

    await expect(page.getByRole('heading', { name: 'បង់ប្រាក់តាម KHQR' })).toBeVisible()
    await expect(page.getByText(E2E_QR_PAYLOAD)).toBeVisible()
    await expect(page.getByText(E2E_ORDER_ID)).toBeVisible()
    await expect(page.getByText('KHQR · Bakong')).toBeVisible()

    await page.getByRole('button', { name: /ពិនិត្យ/ }).click()
    await expect(page.getByText('ការបង់ប្រាក់បានជោគជ័យ!')).toBeVisible({ timeout: 15_000 })
  })
})
