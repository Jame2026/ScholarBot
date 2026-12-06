import 'server-only'

import type { AuthSession } from '@scholarbot/api-client'

import { signInDestination } from '@/features/auth'

import { getAuthApiClient } from './api'
import { setSessionCookie } from './session'

export type SignInResult =
  | { readonly destination: 'student'; readonly expires_in: number }
  | { readonly destination: 'admin' }

export async function signInWithTelegramInitData(initData: string): Promise<SignInResult> {
  return startSession(await getAuthApiClient().auth.telegramWebApp(initData))
}

/**
 * One sign-in for everyone. Students get the session cookie here; staff are sent
 * on to the admin zone, which signs them in itself, so the token issued for this
 * check is revoked rather than left as a stray student session.
 */
export async function signInWithPassword(login: string, password: string): Promise<SignInResult> {
  const session = await getAuthApiClient().auth.login(login, password)
  if (signInDestination(session.user) === 'admin') {
    await getAuthApiClient(session.token)
      .auth.logout()
      .catch(() => undefined)
    return { destination: 'admin' }
  }
  return startSession(session)
}

async function startSession(session: AuthSession): Promise<SignInResult> {
  const expiresIn = Math.max(
    60,
    Math.floor((Date.parse(session.expires_at) - Date.now()) / 1000),
  )
  await setSessionCookie(session.token, expiresIn)
  return { destination: 'student', expires_in: expiresIn }
}
