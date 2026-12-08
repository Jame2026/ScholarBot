import type { ChannelPost } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import type { BaseListQuery } from '@admin/shared/lib/filters';

export interface ChannelPostsPage {
  posts: ChannelPost[];
  total: number;
  totalPages: number;
}

export async function listChannelPosts(query: BaseListQuery): Promise<ChannelPostsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.channelPosts]);
  const response = await client.admin.channelPosts.list({ page: query.page, per_page: query.per_page });
  return {
    posts: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
  };
}
