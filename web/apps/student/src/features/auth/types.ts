/** Where the student is in the sign-in handshake. */
export type AuthStatus = 'idle' | 'authenticating' | 'authenticated' | 'error'

/** Result of posting Telegram `initData` to the BFF Route Handler. */
export interface AuthResult {
  readonly authenticated: boolean
  /** i18n key describing a failure; `null` on success. */
  readonly errorKey: string | null
}
