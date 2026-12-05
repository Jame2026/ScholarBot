import 'server-only'

import { getAuthApiClient } from './api'
import { setSessionCookie } from './session'

/**
 * Server-side Telegram sign-in exchange.
 *
 * The Mini App and the browser login Route Handlers both need the same three steps
 * — forward `initData`, keep the token out of the response body, install the
 * `httpOnly` cookie — so they share this one server module. `initData` is treated as
 * untrusted until the backend verifies its signature (§6/§13); only the stable error
 * code ever crosses back to the client.
 */

export interface TelegramSignInResult {
  /** Seconds until the cookie expires; safe to expose (no token). */
  readonly expires_in: number
}

/**
 * Exchanges Telegram `initData` for a backend session and stores it as a cookie.
 *
 * The access token is deliberately **not** returned: the browser never sees it, so
 * there is nothing to leak through `localStorage`/`sessionStorage` or an XSS payload.
 */
export async function signInWithTelegramInitData(
  initData: string,
): Promise<TelegramSignInResult> {
  const api = getAuthApiClient()
  const session = await api.auth.telegramWebApp(initData)

  await setSessionCookie(session.access_token, session.expires_in)

  return { expires_in: session.expires_in }
}
