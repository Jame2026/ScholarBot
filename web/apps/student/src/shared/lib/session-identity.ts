import type { MeResponse } from '@scholarbot/api-client'

/**
 * The identity surface the app renders.
 *
 * It lives in `shared/lib` (not in a feature) because both the auth and profile
 * features display it and a feature may never import another feature.
 */
export type SessionIdentity = Pick<
  MeResponse['user'],
  'public_id' | 'first_name' | 'last_name'
> & {
  readonly username: string | null
}

/** Extracts the display identity from `/me`. */
export function toSessionIdentity(me: MeResponse): SessionIdentity {
  return {
    public_id: me.user.public_id,
    first_name: me.user.first_name,
    last_name: me.user.last_name,
    username: me.user.telegram_username,
  }
}
