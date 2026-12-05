/**
 * Admin: user accounts.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'
import type { AdminOrder } from './orders'
import type { AdminSubscription } from './subscriptions'

/** An admin-visible user account. */
export interface AdminUser {
  public_id: Id
  telegram_id: number | null
  telegram_username: string | null
  first_name: string
  last_name: string | null
  language: 'km' | 'en'
  role: 'student' | 'staff' | 'admin'
  status: 'active' | 'blocked' | 'deleted'
  grade_id: Id | null
  created_at: IsoDateTime
  updated_at: IsoDateTime
  last_seen_at: IsoDateTime | null
}

/** A Telegram account linked to an admin user. */
export interface TelegramAccount {
  telegram_id: number
  username: string | null
  first_name: string
  last_name: string | null
  is_primary: boolean
}

/** `GET /admin/v1/users/{id}` — the user plus relations for the detail page. */
export interface AdminUserDetail extends AdminUser {
  telegram_accounts: TelegramAccount[]
  subscription: AdminSubscription | null
  orders: AdminOrder[]
}

/** Fields an admin may change on a user. */
export interface AdminUserUpdateInput {
  role?: AdminUser['role']
  status?: AdminUser['status']
  note?: string
}

/** Admin users namespace. */
export interface AdminUsersEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<AdminUser>>
  get: (id: Id) => Promise<AdminUserDetail>
  update: (id: Id, input: AdminUserUpdateInput) => Promise<AdminUser>
}

/** Build the admin users endpoints on top of the shared transport. */
export function createAdminUsersEndpoints(http: ApiTransport): AdminUsersEndpoints {
  return {
    list: (params) => http.getList<AdminUser>('/admin/users', { query: adminQuery(params) }),
    get: (id) => http.get<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`),
    update: (id, input) => http.patch<AdminUser>(`/admin/users/${encodeURIComponent(id)}`, input),
  }
}
