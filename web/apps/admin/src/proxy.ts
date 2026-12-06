import { NextResponse, type NextRequest } from 'next/server'

import { buildCspHeader, createNonce, originOf } from '@/server/csp'
import { getEnv } from '@/env'
import { SHARED_LOGIN_PATH, withBasePath } from '@/shared/constants/routes'
import {
  createCsrfToken,
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  verifySession,
} from '@/server/session-cookie'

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

const PUBLIC_PATHS = new Set(['/api/auth/login', '/api/health'])

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
} as const

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) {
    return true
  }
  return pathname.startsWith('/_next/') || pathname.startsWith('/favicon')
}

function wantsJson(request: NextRequest): boolean {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return true
  }
  const accept = request.headers.get('accept') ?? ''
  return accept.includes('application/json') && !accept.includes('text/html')
}

const HOST_PATTERN = /^[A-Za-z0-9.-]+(?::\d{1,5})?$/

/**
 * The origin the visitor actually used. Behind the student app's `/admin`
 * rewrite the Host header names this zone's internal address, so prefer the
 * forwarded host (validated), falling back to the request's own origin.
 */
function publicOrigin(request: NextRequest): string {
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  if (host && HOST_PATTERN.test(host) && (proto === 'http' || proto === 'https')) {
    return `${proto}://${host}`
  }
  return request.nextUrl.origin
}

/** Redirects to the student app's sign-in, keeping the admin path to come back to. */
function sharedLoginRedirect(
  request: NextRequest,
  adminPath: string,
  expired: boolean,
): NextResponse {
  const url = new URL(SHARED_LOGIN_PATH, publicOrigin(request))
  url.searchParams.set('next', withBasePath(adminPath))
  if (expired) {
    url.searchParams.set('expired', '1')
  }
  const response = NextResponse.redirect(url)
  Object.entries(SECURITY_HEADERS).forEach(([key, value]) => response.headers.set(key, value))
  return response
}

function jsonError(code: string, status: number): NextResponse {
  return NextResponse.json({ error: { code, message: code } }, { status })
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const nonce = createNonce()
  const isDev = process.env.NODE_ENV !== 'production'

  let apiOrigin: string | undefined
  let sessionSecret: string
  try {
    const env = getEnv()
    apiOrigin = originOf(env.ADMIN_API_BASE_URL)
    sessionSecret = env.ADMIN_SESSION_SECRET
  } catch {
    // Never echo configuration values; a broken deployment must fail closed.
    return new NextResponse('Back-office configuration is invalid.', {
      status: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    })
  }

  const csp = buildCspHeader({ nonce, isDev, apiOrigin })
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  // Next.js parses the nonce out of this request header and stamps its scripts.
  requestHeaders.set('Content-Security-Policy', csp)

  const { pathname, search } = request.nextUrl
  const rawSession = request.cookies.get(SESSION_COOKIE_NAME)?.value
  const session = await verifySession(rawSession, sessionSecret)

  const respond = () => {
    const response = NextResponse.next({ request: { headers: requestHeaders } })
    response.headers.set('Content-Security-Policy', csp)
    Object.entries(SECURITY_HEADERS).forEach(([key, value]) => response.headers.set(key, value))
    return response
  }

  // Sign-in lives in the student app. `/login` here (also the shell's `?expired=1`
  // bounce) drops any stale admin session so the shared form starts clean.
  if (pathname === '/login') {
    const next = request.nextUrl.searchParams.get('next')
    const response = sharedLoginRedirect(
      request,
      next && next.startsWith('/') && !next.startsWith('//') ? next : '/',
      request.nextUrl.searchParams.get('expired') === '1',
    )
    response.cookies.delete(SESSION_COOKIE_NAME)
    response.cookies.delete(CSRF_COOKIE_NAME)
    return response
  }

  if (isPublicPath(pathname)) {
    return respond()
  }

  if (!session) {
    if (wantsJson(request)) {
      const response = jsonError('unauthenticated', 401)
      response.headers.set('Content-Security-Policy', csp)
      return response
    }
    return sharedLoginRedirect(request, `${pathname}${search}`, false)
  }

  // Role gate: `verifySession` already rejects unknown roles; this is the
  // explicit, readable statement of the rule (support is read-only).
  if (session.role !== 'admin' && session.role !== 'support') {
    return jsonError('forbidden', 403)
  }

  const response = respond()
  if (!request.cookies.get(CSRF_COOKIE_NAME)?.value) {
    response.cookies.set(CSRF_COOKIE_NAME, createCsrfToken(), {
      httpOnly: false,
      secure: getEnv().ADMIN_COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: getEnv().ADMIN_SESSION_TTL_SECONDS,
    })
  }
  return response
}

export const config = {
  matcher: [
    /*
     * Everything except Next internals and static files. API routes are
     * included so they get the JSON 401/403 behaviour.
     */
    // The zone root (`/admin` with basePath) is not matched by the pattern below.
    '/',
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?)$).*)',
  ],
}
