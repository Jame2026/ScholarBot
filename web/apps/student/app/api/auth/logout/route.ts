import { NextResponse } from 'next/server'

import { revokeSession } from '@/lib/auth'
import { clearSessionCookie } from '@/lib/session'

/**
 * Logout Route Handler (Mini App / fetch-based clients).
 *
 * Browser forms use the `logoutAction` Server Action; this endpoint exists for the
 * Mini App where a full navigation is undesirable. Both paths revoke the backend
 * session and clear the httpOnly cookie.
 */
export async function POST(): Promise<NextResponse> {
  await revokeSession()
  await clearSessionCookie()

  return NextResponse.json({ data: { signedOut: true } }, { headers: { 'Cache-Control': 'no-store' } })
}
