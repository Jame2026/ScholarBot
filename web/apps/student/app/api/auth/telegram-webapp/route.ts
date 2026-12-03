import { NextResponse } from 'next/server'

import { telegramAuthSchema } from '@/features/auth'
import { getAnonymousApiClient } from '@/lib/api-server'
import { errorKeyFromCode } from '@/lib/errors'
import { setSessionCookie } from '@/lib/session'

/**
 * Mini App sign-in Route Handler.
 *
 * Accepts Telegram `initData` from the Mini App, forwards it to
 * `POST /api/v1/auth/telegram-webapp` (the backend verifies the signature), and
 * stores the returned token in an httpOnly cookie.
 *
 * The token is deliberately **not** returned in the body: the browser never sees
 * it, so there is nothing to leak through `localStorage`/`sessionStorage` or an
 * XSS payload. Server Components, Server Actions and Route Handlers call the API
 * with the cookie instead.
 */
export async function POST(request: Request): Promise<NextResponse> {
  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return NextResponse.json(
      { error: { code: 'validation_failed', message: 'Body must be JSON' } },
      { status: 400 },
    )
  }

  const parsed = telegramAuthSchema.safeParse(payload)

  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'validation_failed', message: 'Invalid init data' } },
      { status: 422 },
    )
  }

  try {
    const api = getAnonymousApiClient()
    const session = await api.auth.telegramWebApp(parsed.data.init_data)

    await setSessionCookie(session.access_token, session.expires_in)

    return NextResponse.json(
      { data: { expires_in: session.expires_in } },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    // Only the stable error code crosses the boundary; backend text stays in logs.
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'internal_error'
    const status =
      error && typeof error === 'object' && 'status' in error && typeof error.status === 'number'
        ? error.status
        : 502

    return NextResponse.json(
      { error: { code, message: errorKeyFromCode(code) } },
      { status: status >= 400 && status < 600 ? status : 502 },
    )
  }
}
