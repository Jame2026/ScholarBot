import 'server-only'

import { cookies } from 'next/headers'

import { getServerEnv, isProduction } from './env'
import { SESSION_COOKIE_NAME, resolveSessionCookieName } from './route-policy'

/**
 * Session cookie handling.
 *
 * The backend issues a short-lived bearer token; the Route Handler that talks to
 * `/api/v1/auth/telegram-webapp` stores it in an `httpOnly` cookie so Server
 * Components and Server Actions can call the API on the student's behalf. The
 * token itself never reaches JavaScript, which is stricter than "keep it in
 * memory" and removes the whole class of storage-leak bugs.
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
