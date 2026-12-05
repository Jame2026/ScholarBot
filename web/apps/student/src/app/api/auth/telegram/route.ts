import { NextRequest } from 'next/server'

import { telegramAuthSchema } from '@/features/auth'
import { errorResponse, errorResponseFrom, okResponse } from '@/server/http'
import { signInWithTelegramInitData } from '@/server/telegram'

/**
 * Mini App sign-in (FRONTEND_ARCHITECTURE.md §6).
 *
 * Accepts Telegram `initData` from the Mini App, forwards it to
 * `POST /api/v1/auth/telegram-webapp` (the backend verifies the signature), and stores
 * the returned token in an `httpOnly` cookie.
 *
 * The token is deliberately **not** returned in the body: the browser never sees it, so
 * there is nothing to leak through `localStorage`/`sessionStorage` or an XSS payload.
 * Server Components, Server Actions and Route Handlers call the API with the cookie
 * instead. Re-authenticating after a reload simply re-runs this exchange from
 * `initData`.
 */
export async function POST(request: NextRequest): Promise<Response> {
  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return errorResponse('validation_failed', 400, 'errors.codes.validationError')
  }

  // Shape and size only: the signature is the backend's job, and an oversized body must
  // not reach it.
  const parsed = telegramAuthSchema.safeParse(payload)

  if (!parsed.success) {
    return errorResponse('validation_failed', 422, 'errors.codes.validationError')
  }

  try {
    const result = await signInWithTelegramInitData(parsed.data.init_data)

    return okResponse(result)
  } catch (error) {
    return errorResponseFrom(error)
  }
}
