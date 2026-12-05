import { NextResponse, type NextRequest } from 'next/server';

import { buildCspHeader, createNonce, originOf } from '@/server/csp';
import { getEnv } from '@/env';
import { createCsrfToken, CSRF_COOKIE_NAME, SESSION_COOKIE_NAME, verifySession } from '@/server/session-cookie';

/**
 * Admin edge guard: auth + role gate + per-request CSP nonce.
 *
 * Next 16 renamed `middleware.ts` to `proxy.ts` (the installed 16.5.0 build
 * resolves `proxy.ts` and defaults it to the Node.js runtime), so this file is
 * the supported replacement for middleware.
 *
 * Responsibilities, in order:
 *  1. build a nonce and a strict CSP (FRONTEND_ARCHITECTURE §13);
 *  2. allow the login screen, health check and static assets through;
 *  3. verify the HMAC session cookie and require a staff role (defence in
 *     depth — every action and route handler checks again);
 *  4. bounce unauthenticated document requests to `/login?next=…`, and answer
 *     unauthenticated API requests with a 401 JSON error;
 *  5. make sure a CSRF double-submit cookie exists for the mutation guard.
 */

const PUBLIC_PATHS = new Set(['/login', '/api/auth/login', '/api/health']);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
} as const;

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) {
    return true;
  }
  return pathname.startsWith('/_next/') || pathname.startsWith('/favicon');
}

function wantsJson(request: NextRequest): boolean {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return true;
  }
  const accept = request.headers.get('accept') ?? '';
  return accept.includes('application/json') && !accept.includes('text/html');
}

function jsonError(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code, message: code } }, { status });
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const nonce = createNonce();
  const isDev = process.env.NODE_ENV !== 'production';

  let apiOrigin: string | undefined;
  let sessionSecret: string;
  try {
    const env = getEnv();
    apiOrigin = originOf(env.ADMIN_API_BASE_URL);
    sessionSecret = env.ADMIN_SESSION_SECRET;
  } catch {
    // Never echo configuration values; a broken deployment must fail closed.
    return new NextResponse('Back-office configuration is invalid.', {
      status: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  const csp = buildCspHeader({ nonce, isDev, apiOrigin });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  // Next.js parses the nonce out of this request header and stamps its scripts.
  requestHeaders.set('Content-Security-Policy', csp);

  const { pathname, search } = request.nextUrl;
  const rawSession = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySession(rawSession, sessionSecret);

  const respond = (init?: { redirectTo?: string }) => {
    if (init?.redirectTo) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      url.search = '';
      url.searchParams.set('next', init.redirectTo);
      const redirect = NextResponse.redirect(url);
      redirect.headers.set('Content-Security-Policy', csp);
      Object.entries(SECURITY_HEADERS).forEach(([key, value]) => redirect.headers.set(key, value));
      return redirect;
    }
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set('Content-Security-Policy', csp);
    Object.entries(SECURITY_HEADERS).forEach(([key, value]) => response.headers.set(key, value));
    return response;
  };

  if (isPublicPath(pathname)) {
    // Signed-in staff never need the login form.
    if (pathname === '/login' && session) {
      const url = request.nextUrl.clone();
      url.pathname = '/';
      url.search = '';
      const redirect = NextResponse.redirect(url);
      redirect.headers.set('Content-Security-Policy', csp);
      return redirect;
    }
    return respond();
  }

  if (!session) {
    if (wantsJson(request)) {
      const response = jsonError('unauthenticated', 401);
      response.headers.set('Content-Security-Policy', csp);
      return response;
    }
    return respond({ redirectTo: `${pathname}${search}` });
  }

  // Role gate: `verifySession` already rejects unknown roles; this is the
  // explicit, readable statement of the rule (support is read-only).
  if (session.role !== 'admin' && session.role !== 'support') {
    return jsonError('forbidden', 403);
  }

  const response = respond();
  if (!request.cookies.get(CSRF_COOKIE_NAME)?.value) {
    response.cookies.set(CSRF_COOKIE_NAME, createCsrfToken(), {
      httpOnly: false,
      secure: getEnv().ADMIN_COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: getEnv().ADMIN_SESSION_TTL_SECONDS,
    });
  }
  return response;
}

export const config = {
  matcher: [
    /*
     * Everything except Next internals and static files. API routes are
     * included so they get the JSON 401/403 behaviour.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?)$).*)',
  ],
};
