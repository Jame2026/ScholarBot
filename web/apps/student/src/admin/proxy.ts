import { NextResponse, type NextRequest } from 'next/server'

import { buildCspHeader, createNonce, originOf } from '@admin/server/csp'
import { getEnv } from '@admin/env'
import { ADMIN_BASE_PATH, SHARED_LOGIN_PATH } from '@admin/shared/constants/routes'
import {
  createCsrfToken,
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  verifySession,
} from '@admin/server/session-cookie'

/**
 * Admin proxy logic, called by the unified proxy for `/admin` paths.
 *
 * Receives the full request (pathname includes `/admin`). Strips the prefix
 * internally for path matching, since route handlers and public paths are
 * relative to the admin section.
 */

const PUBLIC_SUFFIXES = new Set(['/api/auth/login', '/api/health'])

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
} as const

function stripAdminPrefix(pathname: string): string {
  if (pathname === ADMIN_BASE_PATH) return '/'
  if (pathname.startsWith(`${ADMIN_BASE_PATH}/`)) return pathname.slice(ADMIN_BASE_PATH.length)
  return pathname
}

function isPublicPath(adminRelative: string): boolean {
  if (PUBLIC_SUFFIXES.has(adminRelative)) return true
  return adminRelative.startsWith('/_next/') || adminRelative.startsWith('/favicon')
}

function wantsJson(request: NextRequest): boolean {
  const adminRelative = stripAdminPrefix(request.nextUrl.pathname)
  if (adminRelative.startsWith('/api/')) return true
  const accept = request.headers.get('accept') ?? ''
  return accept.includes('application/json') && !accept.includes('text/html')
}

function sharedLoginRedirect(
  request: NextRequest,
  nextPath: string,
  expired: boolean,
): NextResponse {
  const url = new URL(SHARED_LOGIN_PATH, request.nextUrl.origin)
  url.searchParams.set('next', nextPath)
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

export async function adminProxy(request: NextRequest): Promise<NextResponse> {
  const nonce = createNonce()
  const isDev = process.env.NODE_ENV !== 'production'

  let apiOrigin: string | undefined
  let sessionSecret: string
  try {
    const env = getEnv()
    apiOrigin = originOf(env.ADMIN_API_BASE_URL)
    sessionSecret = env.ADMIN_SESSION_SECRET
  } catch {
    return new NextResponse('Back-office configuration is invalid.', {
      status: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    })
  }

  const csp = buildCspHeader({ nonce, isDev, apiOrigin })
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', csp)

  const { pathname, search } = request.nextUrl
  const adminRelative = stripAdminPrefix(pathname)
  const rawSession = request.cookies.get(SESSION_COOKIE_NAME)?.value
  const session = await verifySession(rawSession, sessionSecret)

  const respond = () => {
    const response = NextResponse.next({ request: { headers: requestHeaders } })
    response.headers.set('Content-Security-Policy', csp)
    Object.entries(SECURITY_HEADERS).forEach(([key, value]) => response.headers.set(key, value))
    return response
  }

  if (adminRelative === '/login') {
    const next = request.nextUrl.searchParams.get('next')
    const response = sharedLoginRedirect(
      request,
      next && next.startsWith('/') && !next.startsWith('//') ? next : ADMIN_BASE_PATH,
      request.nextUrl.searchParams.get('expired') === '1',
    )
    response.cookies.delete(SESSION_COOKIE_NAME)
    response.cookies.delete(CSRF_COOKIE_NAME)
    return response
  }

  if (isPublicPath(adminRelative)) {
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

  if (session.role !== 'admin' && session.role !== 'support') {
    return jsonError('forbidden', 403)
  }

  const response = respond()
  if (!request.cookies.get(CSRF_COOKIE_NAME)?.value) {
    response.cookies.set(CSRF_COOKIE_NAME, createCsrfToken(), {
      // safe-anything:ignore code.insecure-cookie
      httpOnly: false,
      secure: getEnv().ADMIN_COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/admin',
      maxAge: getEnv().ADMIN_SESSION_TTL_SECONDS,
    })
  }
  return response
}
