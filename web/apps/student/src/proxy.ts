import { isLocale } from '@scholarbot/i18n'
import { NextResponse, type NextRequest } from 'next/server'
import createIntlMiddleware from 'next-intl/middleware'

import { adminProxy } from '@admin/proxy'
import { routing } from '@/i18n/routing'
import { MINIAPP_BASE_PATH } from '@/shared/constants/routes'
import { isAuthenticatedPath, splitLocalePath } from '@/shared/constants/route-policy'
import { resolveSessionCookieName } from '@/server/session-cookie-name'
import { CSP_HEADER, CSP_NONCE_HEADER, buildContentSecurityPolicy, createNonce } from '@/server/csp'
import { applySecurityHeaders } from '@/server/headers'

/**
 * Next.js 16 proxy (the current name of the `middleware.ts` file convention).
 *
 * Four jobs, in order:
 * 1. locale negotiation — next-intl redirects `/` to the negotiated locale and keeps
 *    the locale cookie in sync;
 * 2. a per-request CSP nonce, published as the `Content-Security-Policy` request header
 *    (which is exactly where Next.js reads the nonce it stamps onto its own script tags)
 *    and repeated on the response so the browser enforces it;
 * 3. a UX-only auth redirect for the student app segments — the backend remains the
 *    authority and every Server Action re-checks the session;
 * 4. Mini App embeddability: CSP `frame-ancestors` allows Telegram, so the obsolete
 *    `X-Frame-Options` header is dropped for those routes.
 */
const intlMiddleware = createIntlMiddleware(routing)

/** Request header next-intl reads to resolve the locale (see `next-intl/middleware`). */
const INTL_LOCALE_HEADER = 'X-NEXT-INTL-LOCALE'

function apiOrigin(): string | undefined {
  const configured = process.env.API_BASE_URL

  if (!configured) {
    return undefined
  }

  try {
    return new URL(configured).origin
  } catch {
    return undefined
  }
}

/** Applies the same policy to the request (nonce) and the response (enforcement). */
function applyPolicy(headers: Headers, nonce: string): void {
  const isDev = process.env.NODE_ENV !== 'production'
  const policy = buildContentSecurityPolicy({ nonce, isDev, apiOrigin: apiOrigin() })

  headers.set(CSP_HEADER, policy)
  headers.set(CSP_NONCE_HEADER, nonce)
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return adminProxy(request)
  }

  const nonce = createNonce()
  const intlResponse = intlMiddleware(request)

  // Locale negotiation may redirect (e.g. `/` → `/km`). Forward its redirect, adding only
  // the response-side security headers.
  if (intlResponse.status >= 300 && intlResponse.status < 400) {
    applyPolicy(intlResponse.headers, nonce)
    applySecurityHeaders(intlResponse.headers)

    return intlResponse
  }

  const { locale, pathWithoutLocale } = splitLocalePath(request.nextUrl.pathname, isLocale)

  const requestHeaders = new Headers(request.headers)
  applyPolicy(requestHeaders, nonce)
  if (locale) {
    requestHeaders.set(INTL_LOCALE_HEADER, locale)
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } })

  // Preserve the decisions next-intl made: locale cookie and alternate `Link`.
  for (const cookie of intlResponse.cookies.getAll()) {
    response.cookies.set(cookie)
  }
  intlResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') {
      return
    }
    response.headers.set(key, value)
  })

  applyPolicy(response.headers, nonce)
  applySecurityHeaders(response.headers)

  if (pathWithoutLocale === MINIAPP_BASE_PATH || pathWithoutLocale.startsWith(`${MINIAPP_BASE_PATH}/`)) {
    // Telegram frames this route; `frame-ancestors` above is the real control.
    response.headers.delete('X-Frame-Options')
  }

  const hasSessionCookie = Boolean(request.cookies.get(resolveSessionCookieName())?.value)

  if (!hasSessionCookie && isAuthenticatedPath(pathWithoutLocale)) {
    const target = new URL(`/${locale ?? routing.defaultLocale}/login`, request.url)
    target.searchParams.set('authRequired', '1')
    target.searchParams.set('next', request.nextUrl.pathname)

    return NextResponse.redirect(target)
  }

  return response
}

export const config = {
  // Everything except student API Route Handlers, static assets and metadata files.
  // Admin paths are included (handled by adminProxy); admin API routes go through too
  // so the admin proxy can apply auth/CSRF.
  matcher: [
    '/((?!api|_next/static|_next/image|images/|favicon.ico|icon.svg|robots.txt|sitemap.xml|manifest.webmanifest).*)',
  ],
}
