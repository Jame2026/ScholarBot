/**
 * Student auth: Telegram Mini App sign-in, email/phone + password sign-in, logout.
 */
import type { ApiTransport } from '../core/fetcher'
import type { Id, IsoDateTime } from '../core/wire'

/** The caller's profile (`GET /me`, and the `user` of a new session). */
export interface User {
  public_id: Id
  display_name: string
  /** Highest role held; kept for older clients. */
  role: string
  roles: string[]
  permissions?: string[]
  grade_id: Id | null
  locale: 'km' | 'en'
  status: string
  last_seen_at: IsoDateTime | null
  created_at: IsoDateTime
}

/** A new backend session. `token` is the bearer token; it never reaches the browser. */
export interface AuthSession {
  token: string
  expires_at: IsoDateTime
  user: User
}

export interface AuthEndpoints {
  telegramWebApp: (initData: string) => Promise<AuthSession>
  /** `login` is an email address or a Cambodian phone number. */
  login: (login: string, password: string) => Promise<AuthSession>
  logout: () => Promise<void>
}

export function createAuthEndpoints(http: ApiTransport): AuthEndpoints {
  return {
    telegramWebApp: (initData) =>
      http.post<AuthSession>('/auth/telegram-webapp', { init_data: initData }),
    login: (login, password) => http.post<AuthSession>('/auth/login', { login, password }),
    logout: async () => {
      await http.request<void>('POST', '/auth/logout')
    },
  }
}
