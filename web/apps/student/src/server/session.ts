import 'server-only'

import { cookies } from 'next/headers'
import { cache } from 'react'

import type { MeResponse } from '@scholarbot/api-client'

import { getServerEnv, isProduction } from '@/env'
import { SESSION_COOKIE_NAME } from '@/shared/constants/route-policy'

import { resolveSessionCookieName } from './session-cookie-name'

import { getUserApiClient } from './api'

/**
 * Session handling and server-side authentication helpers.
 *
 * The backend issues a short-lived bearer token; the Route Handlers that talk to
 * `/api/v1/auth/*` store it in an `httpOnly` cookie so Server Components and Server
 * Actions can call the API on the student's behalf. The token itself never reaches
 * JavaScript, which is stricter than "keep it in memory" and removes the whole class
 * of storage-leak bugs (FRONTEND_ARCHITECTURE.md §6).
 *
 * Route guards here only improve the experience: every authenticated read and write
 * still goes through the backend with the student's own token, so the backend remains
 * the authority on access control.
 */

export { SESSION_COOKIE_NAME }

function cookieName(): string {
  return resolveSessionCookieName()
}

/** Reads the raw session token, or `null` when the visitor is anonymous. */
export async function readSessionToken(): Promise<string | null> {
  const store = await cookies()
  const value = store.get(cookieName())?.value
  return value && value.length > 0 ? value : null
}

/** Persists a freshly minted backend token as an httpOnly cookie. */
export async function setSessionCookie(token: string, maxAgeSeconds?: number): Promise<void> {
  const env = getServerEnv()
  const store = await cookies()

  store.set({
    name: cookieName(),
    value: token,
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds ?? env.SESSION_TTL_SECONDS,
  })
}

/** Removes the session cookie (logout). */
export async function clearSessionCookie(): Promise<void> {
  const store = await cookies()

  store.set({
    name: cookieName(),
    value: '',
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

/** Cheap presence check used by layouts; the backend still enforces access. */
export async function hasSessionCookie(): Promise<boolean> {
  return (await readSessionToken()) !== null
}

/** True when a session cookie is present (cheap; no backend round trip). */
export async function isAuthenticated(): Promise<boolean> {
  return (await readSessionToken()) !== null
}

/**
 * Loads `/api/v1/me` for the current cookie.
 *
 * Returns `null` for anonymous visitors and for tokens the backend rejects, so
 * layouts can render a signed-out state instead of an error boundary. User data is
 * always fetched with `no-store`.
 */
export const getMe = cache(async (): Promise<MeResponse | null> => {
  if (!(await isAuthenticated())) {
    return null
  }

  const api = getUserApiClient()

  try {
    return await api.me.get()
  } catch {
    // An expired/invalid token is not a server error: treat it as signed out.
    return null
  }
})

/** Like `getMe()` but throws when anonymous; used by gated route segments. */
export async function requireMe(): Promise<MeResponse> {
  const me = await getMe()

  if (!me) {
    throw new Error('UNAUTHENTICATED')
  }

  return me
}

/** Revokes the backend session, best effort. */
export async function revokeSession(): Promise<void> {
  const api = getUserApiClient()

  try {
    await api.auth.logout()
  } catch {
    // Logout must succeed locally even if the backend is unreachable.
  }
}
