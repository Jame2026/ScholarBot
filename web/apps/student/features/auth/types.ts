import type { MeResponse } from '@scholarbot/api-client'

/** Where the student is in the sign-in handshake. */
export type AuthStatus = 'idle' | 'authenticating' | 'authenticated' | 'error'

/** Result of posting Telegram `initData` to the BFF Route Handler. */
export interface AuthResult {
  readonly authenticated: boolean
  /** i18n key describing a failure; `null` on success. */
  readonly errorKey: string | null
}

/** Minimal identity surface the app renders; the rest lives in `MeResponse`. */
export type SessionIdentity = Pick<MeResponse['user'], 'public_id' | 'first_name' | 'last_name'> & {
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
