import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { ChannelPostsTable } from '@/features/channel-posts/components/ChannelPostsTable';
import { CHANNEL_POST_STATUS_OPTIONS } from '@/features/channel-posts/types';
import { listChannelPosts } from '@/features/channel-posts/queries/channelPostsQueries';
import { channelPostListQuerySchema, parseListQuery, toSortingState } from '@/lib/filters';
import { getTranslator } from '@/lib/i18n';
import { can } from '@/lib/permissions';
import { requireStaff } from '@/lib/session';

export const metadata: Metadata = { title: 'Channel posts' };

/** Channel posts list (scheduled / sent / failed) with dispatch actions. */
export default async function ChannelPostsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(channelPostListQuerySchema, params);
  const session = await requireStaff();
  const t = await getTranslator();
  const { posts, total, totalPages } = await listChannelPosts(query);

  return (
    <div>
      <PageHeader
        title={t('channelPosts.title')}
        description={t('channelPosts.description')}
      />

      <FilterBar
        action="/channel-posts"
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('channelPosts.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('channelPosts.filterStatus'),
            value: query.status,
            allLabel: t('common.all'),
            options: CHANNEL_POST_STATUS_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.labelKey),
            })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <p className="mb-2 text-xs text-slate-500">
        {t('common.showingRange', {
          from: total === 0 ? 0 : (query.page - 1) * query.per_page + 1,
          to: Math.min(query.page * query.per_page, total),
          total,
        })}
      </p>

      {posts.length === 0 ? (
        <EmptyState
          title={t('channelPosts.empty')}
          action={
            <Link href="/channel-posts" className="text-sm font-medium text-blue-700 hover:underline">
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <ChannelPostsTable
          posts={posts}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('channelPosts.empty')}
          canDispatch={can(session.role, 'dispatch_channel_posts')}
        />
      )}
    </div>
  );
}
