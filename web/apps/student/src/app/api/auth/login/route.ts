import { NextRequest } from 'next/server'

import { telegramAuthSchema } from '@/features/auth'
import { errorResponse, errorResponseFrom, okResponse } from '@/server/http'
import { signInWithTelegramInitData } from '@/server/telegram'

/**
 * Browser sign-in (FRONTEND_ARCHITECTURE.md §6).
 *
 * The browser flow and the Mini App flow end in the same place — an `httpOnly`,
 * `Secure`, `SameSite` session cookie that lets Server Components call the backend on
 * the student's behalf — so both Route Handlers share `signInWithTelegramInitData`. The
 * only difference is the transport: a browser posts the payload returned by Telegram's
 * login callback rather than reading `window.Telegram.WebApp.initData`.
 *
 * The cookie is the credential; nothing is returned in the body except its lifetime,
 * and nothing is ever written to `localStorage`.
 *
 * Backend contract note (§17): the one-time-code flow the bot issues from `/start` is
 * not exposed by `@scholarbot/api-client` yet, so today both flows submit Telegram
 * `initData`, which the backend verifies either way.
 */
export async function POST(request: NextRequest): Promise<Response> {
  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return errorResponse('validation_failed', 400, 'errors.codes.validationError')
  }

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
