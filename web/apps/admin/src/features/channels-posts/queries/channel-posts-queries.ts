import type { ChannelPost } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { toApiListParams, type ChannelPostListQuery } from '@/shared/lib/filters';

/** Server-side channel-post queries. */

export interface ChannelPostsPage {
  posts: ChannelPost[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export async function listChannelPosts(query: ChannelPostListQuery): Promise<ChannelPostsPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.channelPosts]);
  const response = await client.admin.channelPosts.list(toApiListParams(query));
  return {
    posts: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}

/**
 * Loads one post from the paginated list endpoint.
 *
 * The admin API exposes no `channelPosts.get`, so the detail page searches for the
 * id and returns `null` when it is absent — which the route turns into a 404. One
 * extra list request is cheaper than a fabricated endpoint.
 */
export async function getChannelPost(postId: string): Promise<ChannelPost | null> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.channelPosts]);
  const response = await client.admin.channelPosts.list({ page: 1, per_page: 100, q: postId });
  const found = response.data.find((post) => post.public_id === postId);
  if (found) {
    return found;
  }
  // Fall back to scanning the second page: `q` is a text search, not an id lookup.
  if (response.meta.total_pages > 1) {
    const second = await client.admin.channelPosts.list({ page: 2, per_page: 100, q: postId });
    return second.data.find((post) => post.public_id === postId) ?? null;
  }
  return null;
}
