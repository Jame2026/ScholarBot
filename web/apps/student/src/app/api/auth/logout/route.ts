import { okResponse } from '@/server/http'
import { clearSessionCookie, revokeSession } from '@/server/session'

/**
 * Logout Route Handler (Mini App / fetch-based clients).
 *
 * Browser forms use the `logoutAction` Server Action; this endpoint exists for the Mini
 * App where a full navigation is undesirable. Both paths revoke the backend session and
 * clear the httpOnly cookie, so a student who taps either one is signed out everywhere.
 */
export async function POST(): Promise<Response> {
  await revokeSession()
  await clearSessionCookie()

  return okResponse({ signedOut: true })
}
