import 'server-only'

import type { MeResponse } from '@scholarbot/api-client'

import { getMe } from '@/server/session'

/**
 * Profile reads.
 *
 * Delegates to `lib/auth` so the session handling (cookie → backend token) has a
 * single implementation. `no-store` is applied there.
 */
export async function getProfile(): Promise<MeResponse | null> {
  return getMe()
}
