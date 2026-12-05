/**
 * Admin: Telegram channel posts.
 *
 * Drafts are composed in the dashboard and dispatched by the backend bot; the
 * dashboard never talks to Telegram directly.
 */

import type { ApiTransport } from '../../core/fetcher'
import type { Id, IsoDateTime, Paginated } from '../../core/wire'
import { adminQuery, type AdminListParams, type AdminReasonInput } from './params'

/** A Telegram channel post. */
export interface ChannelPost {
  public_id: Id
  body: string
  status: 'draft' | 'scheduled' | 'dispatched' | 'failed'
  scheduled_at: IsoDateTime | null
  dispatched_at: IsoDateTime | null
  created_at: IsoDateTime
}

/** Create-post input. */
export interface ChannelPostCreateInput {
  body: string
  scheduled_at?: IsoDateTime
}

/** Admin channel posts namespace. */
export interface AdminChannelPostsEndpoints {
  list: (params?: AdminListParams) => Promise<Paginated<ChannelPost>>
  create: (input: ChannelPostCreateInput) => Promise<ChannelPost>
  dispatch: (id: Id, input?: AdminReasonInput) => Promise<ChannelPost>
}

/** Build the admin channel post endpoints on top of the shared transport. */
export function createAdminChannelPostsEndpoints(http: ApiTransport): AdminChannelPostsEndpoints {
  return {
    list: (params) =>
      http.getList<ChannelPost>('/admin/channel-posts', { query: adminQuery(params) }),
    create: (input) => http.post<ChannelPost>('/admin/channel-posts', input),
    dispatch: (id, input) =>
      http.post<ChannelPost>(
        `/admin/channel-posts/${encodeURIComponent(id)}/dispatch`,
        input ?? {},
      ),
  }
}
