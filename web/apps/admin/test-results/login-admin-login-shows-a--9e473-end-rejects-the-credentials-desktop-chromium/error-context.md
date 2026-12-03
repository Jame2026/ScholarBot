# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: login.spec.ts >> admin login >> shows a localized message when the backend rejects the credentials
- Location: tests\e2e\login.spec.ts:49:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByLabel(/អ៊ីមែល|Email/)

```

# Page snapshot

```yaml
- generic:
  - generic [ref=e3]:
    - generic [ref=e4]:
      - navigation [ref=e6]:
        - button [disabled] [ref=e7]:
          - img "previous" [ref=e8]
        - generic [ref=e10]:
          - generic [ref=e11]: 1/
          - text: "1"
        - button [disabled] [ref=e12]:
          - img "next" [ref=e13]
      - generic [ref=e15]: Next.js 0.0.0 (unknown)Turbopack
    - dialog "Runtime Error" [ref=e20]:
      - generic [ref=e21]:
        - generic [ref=e23]:
          - generic [ref=e24]:
            - generic [ref=e25]: Runtime Error
            - generic [ref=e26]:
              - button "Copy Error Info" [ref=e27]
              - button "No related documentation found" [disabled] [ref=e30]
              - button "Attach Node.js inspector" [ref=e33]
          - generic [ref=e42]: "./apps/admin/app/globals.css Error: Error evaluating Node.js code Error: Cannot find module '@tailwindcss/postcss' [at <anonymous> (turbopack:///[project]/packages/config/src/postcss.ts:7:2)] [at module evaluation (turbopack:///[project]/packages/config/src/postcss.ts:7:2)] [at instantiateModule (turbopack:///[turbopack]/shared/runtime/hmr-runtime.ts:621:5)] [at getOrInstantiateModuleFromParent (turbopack:///[turbopack]/nodejs/runtime/dev-base.ts:93:21)] [at Context.esmImport (turbopack:///[turbopack]/shared/runtime/runtime-utils.ts:658:18)] [at module evaluation (turbopack:///[project]/apps/admin/postcss.config.mjs:1:1)] [at instantiateModule (turbopack:///[turbopack]/shared/runtime/hmr-runtime.ts:621:5)] [at getOrInstantiateModuleFromParent (turbopack:///[turbopack]/nodejs/runtime/dev-base.ts:93:21)] [at Context.esmImport (turbopack:///[turbopack]/shared/runtime/runtime-utils.ts:658:18)] [at createPostcssConfig (turbopack:///[turbopack-node]/transforms/postcss.ts?config=[project]/apps/admin/postcss.config.mjs:12:1)] Import trace: Client Component Browser: ./apps/admin/app/globals.css [Client Component Browser] ./apps/admin/app/layout.tsx [Server Component]"
        - generic [ref=e45]:
          - paragraph [ref=e47]: Call Stack 5
          - generic [ref=e48]:
            - generic [ref=e49]:
              - text: Object.getCompilationErrors
              - button "Sourcemapping failed. Click to log cause of error." [ref=e50]
            - text: file:///C:/Users/Admin/Desktop/ScholarBot/web/node_modules/.pnpm/next@16.5.0_@babel+core@7.2_1690f498051349c0e87d20627764fe0d/node_modules/next/dist/server/dev/hot-reloader-turbopack.js (1684:37)
          - generic [ref=e53]:
            - generic [ref=e54]:
              - text: DevBundlerService.getCompilationError
              - button "Sourcemapping failed. Click to log cause of error." [ref=e55]
            - text: file:///C:/Users/Admin/Desktop/ScholarBot/web/node_modules/.pnpm/next@16.5.0_@babel+core@7.2_1690f498051349c0e87d20627764fe0d/node_modules/next/dist/server/lib/dev-bundler-service.js (84:55)
          - generic [ref=e58]:
            - generic [ref=e59]:
              - text: DevServer.getCompilationError
              - button "Sourcemapping failed. Click to log cause of error." [ref=e60]
            - text: file:///C:/Users/Admin/Desktop/ScholarBot/web/node_modules/.pnpm/next@16.5.0_@babel+core@7.2_1690f498051349c0e87d20627764fe0d/node_modules/next/dist/server/dev/next-dev-server.js (710:42)
          - generic [ref=e63]:
            - generic [ref=e64]:
              - text: DevServer.findPageComponents
              - button "Sourcemapping failed. Click to log cause of error." [ref=e65]
            - text: file:///C:/Users/Admin/Desktop/ScholarBot/web/node_modules/.pnpm/next@16.5.0_@babel+core@7.2_1690f498051349c0e87d20627764fe0d/node_modules/next/dist/server/dev/next-dev-server.js (680:43)
          - generic [ref=e68]:
            - generic [ref=e69]:
              - text: async DevServer.renderErrorToResponseImpl
              - button "Sourcemapping failed. Click to log cause of error." [ref=e70]
            - text: file:///C:/Users/Admin/Desktop/ScholarBot/web/node_modules/.pnpm/next@16.5.0_@babel+core@7.2_1690f498051349c0e87d20627764fe0d/node_modules/next/dist/server/base-server.js (2073:26)
  - alert [ref=e73]
```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test';
  2  | 
  3  | /**
  4  |  * Login end-to-end coverage with **no live backend**.
  5  |  *
  6  |  * Two layers are exercised without a real API:
  7  |  *  - the proxy auth gate (an anonymous document request is redirected to
  8  |  *    `/login`, with the original path preserved as `?next=`);
  9  |  *  - the login Route Handler boundary, whose response is stubbed at the browser
  10 |  *    edge (`/api/auth/login`), so the credential exchange with the backend never
  11 |  *    happens. That is deliberate: an e2e test must never call a real auth service.
  12 |  *
  13 |  * The form's client-side Zod validation is also asserted, because a malformed
  14 |  * email must never leave the browser.
  15 |  */
  16 | 
  17 | const LOGIN_ROUTE = '**/api/auth/login';
  18 | 
  19 | test.describe('admin login', () => {
  20 |   test('redirects an anonymous visitor to the login screen and keeps the target', async ({
  21 |     page,
  22 |   }) => {
  23 |     await page.goto('/orders');
  24 | 
  25 |     await expect(page).toHaveURL(/\/login\?next=%2Forders$/);
  26 |     await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  27 |     // Back-office vocabulary is Khmer by default; the exact string comes from the
  28 |     // admin catalog, so the assertion targets the form controls instead.
  29 |     await expect(page.getByLabel(/អ៊ីមែល|Email/)).toBeVisible();
  30 |   });
  31 | 
  32 |   test('rejects an invalid email without posting it', async ({ page }) => {
  33 |     let posted = false;
  34 |     await page.route(LOGIN_ROUTE, async (route) => {
  35 |       posted = true;
  36 |       await route.fulfill({ status: 500, json: { ok: false } });
  37 |     });
  38 | 
  39 |     await page.goto('/login');
  40 |     await page.getByLabel(/អ៊ីមែល|Email/).fill('not-an-email');
  41 |     await page.getByLabel(/ពាក្យសម្ងាត់|Password/).fill('secret-password');
  42 |     await page.getByRole('button', { name: /ចូលប្រើ|Sign in/ }).click();
  43 | 
  44 |     // The Zod resolver stops submission; the alert is a field-level message.
  45 |     await expect(page.getByText(/អ៊ីមែលមិនត្រឹមត្រូវ|valid email/)).toBeVisible();
  46 |     expect(posted).toBe(false);
  47 |   });
  48 | 
  49 |   test('shows a localized message when the backend rejects the credentials', async ({ page }) => {
  50 |     await page.route(LOGIN_ROUTE, async (route) => {
  51 |       await route.fulfill({
  52 |         status: 401,
  53 |         contentType: 'application/json',
  54 |         body: JSON.stringify({
  55 |           ok: false,
  56 |           code: 'invalid_credentials',
  57 |           message: 'invalid_credentials',
  58 |         }),
  59 |       });
  60 |     });
  61 | 
  62 |     await page.goto('/login');
> 63 |     await page.getByLabel(/អ៊ីមែល|Email/).fill('staff@scholarbot.app');
     |                                           ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  64 |     await page.getByLabel(/ពាក្យសម្ងាត់|Password/).fill('wrong-password');
  65 |     await page.getByRole('button', { name: /ចូលប្រើ|Sign in/ }).click();
  66 | 
  67 |     const alert = page.getByRole('alert');
  68 |     await expect(alert).toBeVisible();
  69 |     // Never the raw backend text (`invalid_credentials`), always the catalog text.
  70 |     await expect(alert).not.toHaveText('invalid_credentials');
  71 |     await expect(alert).toHaveText(/អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ|email or password is incorrect/);
  72 |   });
  73 | 
  74 |   test('surfaces a network failure as a friendly message', async ({ page }) => {
  75 |     await page.route(LOGIN_ROUTE, async (route) => {
  76 |       await route.abort('failed');
  77 |     });
  78 | 
  79 |     await page.goto('/login');
  80 |     await page.getByLabel(/អ៊ីមែល|Email/).fill('staff@scholarbot.app');
  81 |     await page.getByLabel(/ពាក្យសម្ងាត់|Password/).fill('secret-password');
  82 |     await page.getByRole('button', { name: /ចូលប្រើ|Sign in/ }).click();
  83 | 
  84 |     await expect(page.getByRole('alert')).toHaveText(
  85 |       /មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេបានទេ|Could not reach the server/,
  86 |     );
  87 |   });
  88 | });
  89 | 
```