/**
 * Admin: scheduled Telegram channel posts (read-only).
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams } from './params'

export interface ChannelPost {
  id: Id
  kind: string
  body_km: string
  status: string
  scheduled_at: IsoDateTime
  sent_at: IsoDateTime | null
  created_at: IsoDateTime
}

export interface AdminChannelPostsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<ChannelPost>>
}

export function createAdminChannelPostsEndpoints(http: ApiTransport): AdminChannelPostsEndpoints {
  return {
    list: (params) => http.getList<ChannelPost>('/channel-posts', { query: adminQuery(params) }),
  }
}
