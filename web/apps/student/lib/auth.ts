import 'server-only'

import type { MeResponse } from '@scholarbot/api-client'

import { NO_STORE, getServerApiClient } from './api-server'
import { readSessionToken } from './session'

/**
 * Server-side authentication helpers.
 *
 * Route guards only improve the experience: every authenticated read and write
 * below still goes through the backend with the student's own token, so the
 * backend remains the authority on access control.
 */

/** True when a session cookie is present (cheap; no backend round trip). */
export async function isAuthenticated(): Promise<boolean> {
  return (await readSessionToken()) !== null
}

/**
 * Loads `/api/v1/me` for the current cookie.
 *
 * Returns `null` for anonymous visitors and for tokens the backend rejects, so
 * layouts can render a signed-out state instead of an error boundary. User data
 * is always fetched with `no-store`.
 */
export async function getMe(): Promise<MeResponse | null> {
  if (!(await isAuthenticated())) {
    return null
  }

  const api = getServerApiClient(NO_STORE)

  try {
    return await api.me.get()
  } catch {
    // An expired/invalid token is not a server error: treat it as signed out.
    return null
  }
}

/** Like `getMe()` but throws when anonymous; used by gated route segments. */
export async function requireMe(): Promise<MeResponse> {
  const me = await getMe()

  if (!me) {
    throw new Error('UNAUTHENTICATED')
  }

  return me
}

/** Revokes the backend session, best effort, then clears the cookie. */
export async function revokeSession(): Promise<void> {
  const api = getServerApiClient(NO_STORE)

  try {
    await api.auth.logout()
  } catch {
    // Logout must succeed locally even if the backend is unreachable.
  }
}
