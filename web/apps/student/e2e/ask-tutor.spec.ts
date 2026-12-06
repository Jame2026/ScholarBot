import { expect, test, useStubApi } from './fixtures/e2e'
import { E2E_ANSWER } from './fixtures/stub-api'

useStubApi()

const QUESTION = 'តើសមីការ quadratic ដោះស្រាយដោយរបៀបណា?'

test.beforeEach(async ({ signIn }) => {
  await signIn()
})

async function ask(page: import('@playwright/test').Page, question: string): Promise<void> {
  await page.getByLabel('សំណួររបស់អ្នក').fill(question)
  await page.getByRole('button', { name: 'ផ្ញើ' }).click()
}

test.describe('ask tutor', () => {
  test('streams a Khmer answer through the relay with sources and feedback', async ({ page }) => {
    await page.goto('/km/tutor')
    await ask(page, QUESTION)

    await expect(page.getByRole('log')).toContainText(E2E_ANSWER)
    await expect(page.getByRole('link', { name: /សមីការ quadratic/ })).toHaveAttribute(
      'href',
      '/km/lessons?lesson=42',
    )

    const helpful = page.getByRole('button', { name: 'មានប្រយោជន៍', exact: true })
    await helpful.click()
    await expect(helpful).toHaveAttribute('aria-pressed', 'true')
  })

  test('prefills an exercise from the reader', async ({ page }) => {
    await page.goto('/km/lessons/2/7/42')
    await page.getByRole('link', { name: 'សួរគ្រូ AI អំពីលំហាត់នេះ' }).click()

    await expect(page).toHaveURL(/\/km\/tutor\?/)
    await expect(page.getByLabel('សំណួររបស់អ្នក')).toHaveValue('ចូរដោះស្រាយ x² - 5x + 6 = 0។')
  })

  test('counts down the daily quota and locks the composer at the limit', async ({ page }) => {
    await page.goto('/km/tutor')
    await expect(page.getByText('នៅសល់ 2 ក្នុង 2')).toBeVisible()

    await ask(page, QUESTION)
    await expect(page.getByRole('log')).toContainText(E2E_ANSWER)
    await expect(page.getByText('នៅសល់ 1 ក្នុង 2')).toBeVisible()

    await ask(page, `${QUESTION} ២`)
    await expect(page.getByText('អ្នកបានប្រើសំណួរប្រចាំថ្ងៃអស់ហើយ')).toBeVisible()
    await expect(page.getByRole('link', { name: 'ដំឡើងកញ្ចប់ ដើម្បីសួរបន្ថែម' })).toHaveAttribute(
      'href',
      '/km/subscription',
    )
    await expect(page.getByRole('button', { name: 'ផ្ញើ' })).toBeDisabled()
  })
})
