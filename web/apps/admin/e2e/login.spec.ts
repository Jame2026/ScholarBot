import { expect, test } from '@playwright/test';

/**
 * Login end-to-end coverage with **no live backend**.
 *
 * Two layers are exercised without a real API:
 *  - the proxy auth gate (an anonymous document request is redirected to
 *    `/login`, with the original path preserved as `?next=`);
 *  - the login Route Handler boundary, whose response is stubbed at the browser
 *    edge (`/api/auth/login`), so the credential exchange with the backend never
 *    happens. That is deliberate: an e2e test must never call a real auth service.
 *
 * The form's client-side Zod validation is also asserted, because a malformed
 * email must never leave the browser.
 */

const LOGIN_ROUTE = '**/api/auth/login';

test.describe('admin login', () => {
  test('redirects an anonymous visitor to the login screen and keeps the target', async ({
    page,
  }) => {
    await page.goto('/orders');

    await expect(page).toHaveURL(/\/login\?next=%2Forders$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Back-office vocabulary is Khmer by default; the exact string comes from the
    // admin catalog, so the assertion targets the form controls instead.
    await expect(page.getByLabel(/អ៊ីមែល|Email/)).toBeVisible();
  });

  test('rejects an invalid email without posting it', async ({ page }) => {
    let posted = false;
    await page.route(LOGIN_ROUTE, async (route) => {
      posted = true;
      await route.fulfill({ status: 500, json: { ok: false } });
    });

    await page.goto('/login');
    await page.getByLabel(/អ៊ីមែល|Email/).fill('not-an-email');
    await page.getByLabel(/ពាក្យសម្ងាត់|Password/).fill('secret-password');
    await page.getByRole('button', { name: /ចូលប្រើ|Sign in/ }).click();

    // The Zod resolver stops submission; the alert is a field-level message.
    await expect(page.getByText(/អ៊ីមែលមិនត្រឹមត្រូវ|valid email/)).toBeVisible();
    expect(posted).toBe(false);
  });

  test('shows a localized message when the backend rejects the credentials', async ({ page }) => {
    await page.route(LOGIN_ROUTE, async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          code: 'invalid_credentials',
          message: 'invalid_credentials',
        }),
      });
    });

    await page.goto('/login');
    await page.getByLabel(/អ៊ីមែល|Email/).fill('staff@scholarbot.app');
    await page.getByLabel(/ពាក្យសម្ងាត់|Password/).fill('wrong-password');
    await page.getByRole('button', { name: /ចូលប្រើ|Sign in/ }).click();

    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    // Never the raw backend text (`invalid_credentials`), always the catalog text.
    await expect(alert).not.toHaveText('invalid_credentials');
    await expect(alert).toHaveText(/អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ|email or password is incorrect/);
  });

  test('surfaces a network failure as a friendly message', async ({ page }) => {
    await page.route(LOGIN_ROUTE, async (route) => {
      await route.abort('failed');
    });

    await page.goto('/login');
    await page.getByLabel(/អ៊ីមែល|Email/).fill('staff@scholarbot.app');
    await page.getByLabel(/ពាក្យសម្ងាត់|Password/).fill('secret-password');
    await page.getByRole('button', { name: /ចូលប្រើ|Sign in/ }).click();

    await expect(page.getByRole('alert')).toHaveText(
      /មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេបានទេ|Could not reach the server/,
    );
  });
});
