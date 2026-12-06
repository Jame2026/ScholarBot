import { createHmac } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { expect, test, type Page } from '@playwright/test';

/**
 * Refund-confirm end-to-end coverage with **no live backend**.
 *
 * The admin API is stubbed by a tiny HTTP server started inside this spec, and the
 * dashboard session cookie is signed with the same development secret used by the
 * local server (`.env.local`). That combination lets the real server-rendered order
 * page, the real Server Action and the real refund dialog run end to end while no
 * payment provider, database or backend process is involved.
 *
 * What is asserted (the security-relevant part of the flow):
 *  1. the refund action is offered only for a paid order with a remaining balance;
 *  2. confirming is impossible without a reason of the required length;
 *  3. an amount above the refundable remainder is rejected in the dialog;
 *  4. a valid submission calls the refund endpoint exactly once and reports success.
 */

const STUB_PORT = 4010;
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ?? 'dev-only-admin-session-secret-not-for-production-use';
const SESSION_COOKIE = 'sb_admin_session';

const ORDER_ID = '01E2EORDERPAID000000000001';
const ORDER_AMOUNT_MINOR = 12_500; // $125.00

const orderSummary = {
  order_public_id: ORDER_ID,
  status: 'paid',
  currency: 'USD',
  amount_minor: ORDER_AMOUNT_MINOR,
  expires_at: '2025-01-10T03:15:00Z',
  created_at: '2025-01-10T03:00:00Z',
};

const orderPayload = {
  ...orderSummary,
  user_public_id: '01E2EUSER00000000000000001',
  payments: [
    {
      id: '1',
      provider: 'bakong',
      provider_ref: 'ABA-2025-000123',
      method: 'khqr',
      currency: 'USD',
      amount_minor: ORDER_AMOUNT_MINOR,
      status: 'paid',
      paid_at: '2025-01-10T03:04:05Z',
    },
  ],
  refunds: [],
};

const refundPayload = {
  id: '1',
  amount_minor: 2500,
  reason: 'Duplicate charge reported by the student',
  status: 'pending',
  created_at: '2025-01-11T02:00:00Z',
};

interface StubRequests {
  refundCalls: Array<{ orderId: string; body: unknown }>;
}

// One stub server and call log shared by the file, so its tests must not be split across workers.
test.describe.configure({ mode: 'serial' });

let server: Server;
let requests: StubRequests;

function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (raw.length === 0) {
    return null;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

function startStubApi(): Promise<Server> {
  requests = { refundCalls: [] };
  const httpServer = createServer((request, response) => {
    void (async () => {
      const url = new URL(request.url ?? '/', `http://127.0.0.1:${STUB_PORT}`);
      const path = url.pathname;

      if (request.method === 'GET' && path === `/admin/v1/orders/${ORDER_ID}`) {
        json(response, 200, { data: orderPayload, meta: null });
        return;
      }

      if (request.method === 'GET' && path === '/admin/v1/orders') {
        json(response, 200, {
          data: [orderSummary],
          meta: { page: 1, per_page: 20, total: 1, total_pages: 1 },
        });
        return;
      }

      const refundMatch = new RegExp(`^/admin/v1/orders/([^/]+)/refund$`).exec(path);
      if (request.method === 'POST' && refundMatch) {
        const body = await readBody(request);
        requests.refundCalls.push({ orderId: refundMatch[1] ?? '', body });
        json(response, 200, { data: refundPayload, meta: null });
        return;
      }

      // Any other endpoint the layout might touch: answer with an empty page so
      // an unrelated query cannot fail the flow under test.
      if (request.method === 'GET' && path.startsWith('/admin/v1/')) {
        json(response, 200, {
          data: [],
          meta: { page: 1, per_page: 20, total: 0, total_pages: 1 },
        });
        return;
      }

      json(response, 404, { error: { code: 'not_found', message: 'not found' } });
    })();
  });

  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(STUB_PORT, '127.0.0.1', () => resolve(httpServer));
  });
}

function base64Url(input: Buffer | string): string {
  const buffer = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Mints the same cookie the login Route Handler would mint:
 * `base64url(payload).base64url(hmacSHA256(payload))`.
 */
function signSession(payload: Record<string, unknown>): string {
  const encoded = base64Url(JSON.stringify(payload));
  const signature = createHmac('sha256', SESSION_SECRET).update(encoded).digest();
  return `${encoded}.${base64Url(signature)}`;
}

function sessionCookieValue(): string {
  const now = Math.floor(Date.now() / 1000);
  return signSession({
    token: 'stub-backend-token',
    userPublicId: 'usr_admin_e2e',
    displayName: 'E2E Admin',
    role: 'admin',
    issuedAt: now,
    expiresAt: now + 3600,
  });
}

async function signIn(page: Page): Promise<void> {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE,
      value: sessionCookieValue(),
      domain: '127.0.0.1',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
    {
      // Double-submit token; the proxy also mints one, this just removes the
      // first-request race in the test.
      name: 'sb_admin_csrf',
      value: 'e2e-csrf-token-0123456789abcdef',
      domain: '127.0.0.1',
      path: '/',
      httpOnly: false,
      sameSite: 'Lax',
    },
  ]);
}

test.beforeAll(async () => {
  server = await startStubApi();
  const address = server.address() as AddressInfo | null;
  expect(address?.port).toBe(STUB_PORT);
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test.describe('refund confirmation', () => {
  test('shows the order with provider reference and refundable balance', async ({ page }) => {
    await page.goto(`/orders/${ORDER_ID}`);

    await expect(page.getByRole('heading', { level: 1 })).toContainText('125.00');
    await expect(page.getByText(ORDER_ID).first()).toBeVisible();
    await expect(page.getByRole('cell', { name: 'ABA-2025-000123' })).toBeVisible();
    await expect(page.getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ })).toBeVisible();
  });

  test('requires a reason before the refund can be confirmed', async ({ page }) => {
    await page.goto(`/orders/${ORDER_ID}`);
    await page.getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ }).click();

    const dialog = page.getByRole('dialog', { name: /ដាក់ប្រាក់វិញសម្រាប់ការបញ្ជាទិញ|Refund this order/ });
    await expect(dialog).toBeVisible();

    // Confirming with an empty reason must not call the API.
    await dialog.getByRole('button', { name: /ដាក់ប្រាក់វិញឥឡូវ|Refund now/ }).click();
    await expect(dialog.getByRole('alert').filter({ hasText: /យ៉ាងហោចណាស់|at least/ })).toBeVisible();
    expect(requests.refundCalls).toHaveLength(0);
  });

  test('rejects an amount above the refundable remainder', async ({ page }) => {
    await page.goto(`/orders/${ORDER_ID}`);
    await page.getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ }).click();

    const dialog = page.getByRole('dialog', { name: /ដាក់ប្រាក់វិញសម្រាប់ការបញ្ជាទិញ|Refund this order/ });
    await dialog
      .getByRole('textbox')
      .nth(0)
      .fill('9999');
    await dialog
      .getByRole('textbox')
      .nth(1)
      .fill('Customer was charged twice for the same month');
    await dialog.getByRole('button', { name: /ដាក់ប្រាក់វិញឥឡូវ|Refund now/ }).click();

    await expect(dialog.getByRole('alert').filter({ hasText: /មិនអាចលើសពី|at most/ })).toBeVisible();
    expect(requests.refundCalls).toHaveLength(0);
  });

  test('submits a valid partial refund once and reports success', async ({ page }) => {
    await page.goto(`/orders/${ORDER_ID}`);
    await page.getByRole('button', { name: /ដាក់ប្រាក់វិញ|Refund/ }).click();

    const dialog = page.getByRole('dialog', { name: /ដាក់ប្រាក់វិញសម្រាប់ការបញ្ជាទិញ|Refund this order/ });
    await dialog.getByRole('textbox').nth(0).fill('25.00');
    await dialog
      .getByRole('textbox')
      .nth(1)
      .fill('Duplicate charge reported by the student');
    await dialog.getByRole('button', { name: /ដាក់ប្រាក់វិញឥឡូវ|Refund now/ }).click();

    // Success toast from `useToast`, then the dialog closes.
    await expect(page.getByText(/បានដាក់សំណើដាក់ប្រាក់វិញ|Refund request submitted/)).toBeVisible();
    await expect(dialog).toBeHidden();

    expect(requests.refundCalls).toHaveLength(1);
    const call = requests.refundCalls[0];
    expect(call?.orderId).toBe(ORDER_ID);
    const body = call?.body as { amount_minor?: unknown; reason?: unknown } | null;
    // Minor units, integer, and the exact reason the staff member typed.
    expect(body?.amount_minor).toBe(2500);
    expect(body?.reason).toBe('Duplicate charge reported by the student');
  });
});
