/**
 * Authentication and the current user's account.
 *
 * `POST /auth/telegram-webapp` exchanges Mini App `initData` for a session
 * token. The backend treats `initData` as untrusted until it verifies the HMAC
 * (FRONTEND_ARCHITECTURE.md §13); the client only forwards the raw string.
 */

import type { ApiTransport } from '../core/fetcher'
import type { Id, IsoDateTime } from '../core/wire'
import type { MeResponse } from './billing'

/** Response from `POST /auth/telegram-webapp`. */
export interface AuthSession {
  access_token: string
  token_type: string
  expires_in: number
}

/** A student or staff account. */
export interface User {
  public_id: Id
  telegram_id: number | null
  telegram_username: string | null
  first_name: string
  last_name: string | null
  language: 'km' | 'en'
  role: 'student' | 'staff' | 'admin'
  grade_id: Id | null
  created_at: IsoDateTime
}

/** Auth namespace of the API client. */
export interface AuthEndpoints {
  /** Exchange Mini App `initData` for a bearer token. */
  telegramWebApp: (initData: string) => Promise<AuthSession>
  /** The authenticated account. */
  me: () => Promise<MeResponse>
  /** Revoke the current session cookie/token. */
  logout: () => Promise<void>
}

/** Build the auth endpoints on top of the shared transport. */
export function createAuthEndpoints(http: ApiTransport): AuthEndpoints {
  return {
    telegramWebApp: (initData) =>
      http.post<AuthSession>('/auth/telegram-webapp', { init_data: initData }),
    me: () => http.get<MeResponse>('/auth/me'),
    logout: async () => {
      await http.request<void>('POST', '/auth/logout')
    },
  }
}
