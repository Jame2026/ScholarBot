/**
 * Admin: user accounts and role grants.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

/** A user as staff see it. `role` is the highest role held. */
export interface AdminUser {
  public_id: Id
  display_name: string
  role: string
  roles: string[]
  grade_id: Id | null
  locale: string
  status: 'active' | 'blocked' | 'deleted' | string
  last_seen_at: IsoDateTime | null
  created_at: IsoDateTime
}

/** Body of a role grant or revoke; the reason lands in the audit log. */
export interface AdminRoleChangeInput {
  reason: string
}

export interface AdminUsersEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<AdminUser>>
  get: (id: Id) => Promise<AdminUser>
  grantRole: (id: Id, role: string, input: AdminRoleChangeInput) => Promise<void>
  revokeRole: (id: Id, role: string, input: AdminRoleChangeInput) => Promise<void>
}

export function createAdminUsersEndpoints(http: ApiTransport): AdminUsersEndpoints {
  const rolePath = (id: Id, role: string) =>
    `/users/${encodeURIComponent(id)}/roles/${encodeURIComponent(role)}`
  return {
    list: (params) => http.getList<AdminUser>('/users', { query: adminQuery(params) }),
    get: (id) => http.get<AdminUser>(`/users/${encodeURIComponent(id)}`),
    grantRole: (id, role, input) => http.put<void>(rolePath(id, role), input),
    revokeRole: (id, role, input) => http.request<void>('DELETE', rolePath(id, role), { body: input }),
  }
}
