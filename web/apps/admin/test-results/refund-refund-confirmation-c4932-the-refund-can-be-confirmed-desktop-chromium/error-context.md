# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: refund.spec.ts >> refund confirmation >> requires a reason before the refund can be confirmed
- Location: tests\e2e\refund.spec.ts:216:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ })

```

# Test source

```ts
  118 |         requests.refundCalls.push({ orderId: refundMatch[1] ?? '', body });
  119 |         json(response, 200, { data: refundPayload, meta: null });
  120 |         return;
  121 |       }
  122 | 
  123 |       // Any other endpoint the layout might touch: answer with an empty page so
  124 |       // an unrelated query cannot fail the flow under test.
  125 |       if (request.method === 'GET' && path.startsWith('/admin/v1/')) {
  126 |         json(response, 200, {
  127 |           data: [],
  128 |           meta: { page: 1, per_page: 20, total: 0, total_pages: 1 },
  129 |         });
  130 |         return;
  131 |       }
  132 | 
  133 |       json(response, 404, { error: { code: 'not_found', message: 'not found' } });
  134 |     })();
  135 |   });
  136 | 
  137 |   return new Promise((resolve, reject) => {
  138 |     httpServer.once('error', reject);
  139 |     httpServer.listen(STUB_PORT, '127.0.0.1', () => resolve(httpServer));
  140 |   });
  141 | }
  142 | 
  143 | function base64Url(input: Buffer | string): string {
  144 |   const buffer = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  145 |   return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  146 | }
  147 | 
  148 | /**
  149 |  * Mints the same cookie the login Route Handler would mint:
  150 |  * `base64url(payload).base64url(hmacSHA256(payload))`.
  151 |  */
  152 | function signSession(payload: Record<string, unknown>): string {
  153 |   const encoded = base64Url(JSON.stringify(payload));
  154 |   const signature = createHmac('sha256', SESSION_SECRET).update(encoded).digest();
  155 |   return `${encoded}.${base64Url(signature)}`;
  156 | }
  157 | 
  158 | function sessionCookieValue(): string {
  159 |   const now = Math.floor(Date.now() / 1000);
  160 |   return signSession({
  161 |     token: 'stub-backend-token',
  162 |     userPublicId: 'usr_admin_e2e',
  163 |     displayName: 'E2E Admin',
  164 |     role: 'admin',
  165 |     issuedAt: now,
  166 |     expiresAt: now + 3600,
  167 |   });
  168 | }
  169 | 
  170 | async function signIn(page: Page): Promise<void> {
  171 |   await page.context().addCookies([
  172 |     {
  173 |       name: SESSION_COOKIE,
  174 |       value: sessionCookieValue(),
  175 |       domain: '127.0.0.1',
  176 |       path: '/',
  177 |       httpOnly: true,
  178 |       sameSite: 'Lax',
  179 |     },
  180 |     {
  181 |       // Double-submit token; the proxy also mints one, this just removes the
  182 |       // first-request race in the test.
  183 |       name: 'sb_admin_csrf',
  184 |       value: 'e2e-csrf-token-0123456789abcdef',
  185 |       domain: '127.0.0.1',
  186 |       path: '/',
  187 |       httpOnly: false,
  188 |       sameSite: 'Lax',
  189 |     },
  190 |   ]);
  191 | }
  192 | 
  193 | test.beforeAll(async () => {
  194 |   server = await startStubApi();
  195 |   const address = server.address() as AddressInfo | null;
  196 |   expect(address?.port).toBe(STUB_PORT);
  197 | });
  198 | 
  199 | test.afterAll(async () => {
  200 |   await new Promise<void>((resolve) => server.close(() => resolve()));
  201 | });
  202 | 
  203 | test.beforeEach(async ({ page }) => {
  204 |   await signIn(page);
  205 | });
  206 | 
  207 | test.describe('refund confirmation', () => {
  208 |   test('shows the order with provider reference and refundable balance', async ({ page }) => {
  209 |     await page.goto(`/orders/${ORDER_ID}`);
  210 | 
  211 |     await expect(page.getByRole('heading', { level: 1 })).toContainText(ORDER_ID);
  212 |     await expect(page.getByText('ABA-2025-000123')).toBeVisible();
  213 |     await expect(page.getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ })).toBeVisible();
  214 |   });
  215 | 
  216 |   test('requires a reason before the refund can be confirmed', async ({ page }) => {
  217 |     await page.goto(`/orders/${ORDER_ID}`);
> 218 |     await page.getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ }).click();
      |                                                                      ^ Error: locator.click: Test timeout of 30000ms exceeded.
  219 | 
  220 |     const dialog = page.getByRole('dialog');
  221 |     await expect(dialog).toBeVisible();
  222 | 
  223 |     // Confirming with an empty reason must not call the API.
  224 |     await dialog.getByRole('button', { name: /ដាក់ប្រាក់វិញឥឡូវ|Refund now/ }).click();
  225 |     await expect(dialog.getByText(/យ៉ាងហោចណាស់|at least/)).toBeVisible();
  226 |     expect(requests.refundCalls).toHaveLength(0);
  227 |   });
  228 | 
  229 |   test('rejects an amount above the refundable remainder', async ({ page }) => {
  230 |     await page.goto(`/orders/${ORDER_ID}`);
  231 |     await page.getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ }).click();
  232 | 
  233 |     const dialog = page.getByRole('dialog');
  234 |     await dialog
  235 |       .getByRole('textbox')
  236 |       .nth(0)
  237 |       .fill('9999');
  238 |     await dialog
  239 |       .getByRole('textbox')
  240 |       .nth(1)
  241 |       .fill('Customer was charged twice for the same month');
  242 |     await dialog.getByRole('button', { name: /ដាក់ប្រាក់វិញឥឡូវ|Refund now/ }).click();
  243 | 
  244 |     await expect(dialog.getByText(/មិនអាចលើសពី|at most/)).toBeVisible();
  245 |     expect(requests.refundCalls).toHaveLength(0);
  246 |   });
  247 | 
  248 |   test('submits a valid partial refund once and reports success', async ({ page }) => {
  249 |     await page.goto(`/orders/${ORDER_ID}`);
  250 |     await page.getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ }).click();
  251 | 
  252 |     const dialog = page.getByRole('dialog');
  253 |     await dialog.getByRole('textbox').nth(0).fill('25.00');
  254 |     await dialog
  255 |       .getByRole('textbox')
  256 |       .nth(1)
  257 |       .fill('Duplicate charge reported by the student');
  258 |     await dialog.getByRole('button', { name: /ដាក់ប្រាក់វិញឥឡូវ|Refund now/ }).click();
  259 | 
  260 |     // Success toast from `useToast`, then the dialog closes.
  261 |     await expect(page.getByText(/បានដាក់សំណើដាក់ប្រាក់វិញ|Refund request submitted/)).toBeVisible();
  262 |     await expect(dialog).toBeHidden();
  263 | 
  264 |     expect(requests.refundCalls).toHaveLength(1);
  265 |     const call = requests.refundCalls[0];
  266 |     expect(call?.orderId).toBe(ORDER_ID);
  267 |     const body = call?.body as { amount_minor?: unknown; reason?: unknown } | null;
  268 |     // Minor units, integer, and the exact reason the staff member typed.
  269 |     expect(body?.amount_minor).toBe(2500);
  270 |     expect(body?.reason).toBe('Duplicate charge reported by the student');
  271 |   });
  272 | });
  273 | 
```