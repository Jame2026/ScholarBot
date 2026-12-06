import type { Metadata } from 'next';

import { ChannelPostsTable, listChannelPosts } from '@/features/channels-posts';
import { getTranslator } from '@/i18n/request';
import { baseListQuerySchema, parseListQuery, type RawSearchParams } from '@/shared/lib/filters';
import { PageHeader } from '@/widgets/page-header';

export const metadata: Metadata = { title: 'Channel posts' };

/** Scheduled and sent Telegram channel posts (read-only). */
export default async function ChannelPostsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const query = parseListQuery(baseListQuerySchema, await searchParams);
  const t = await getTranslator();
  const { posts, totalPages } = await listChannelPosts(query);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('channelPosts.title')} description={t('channelPosts.description')} />
      <ChannelPostsTable
        posts={posts}
        pageIndex={Math.max(0, query.page - 1)}
        pageSize={query.per_page}
        pageCount={totalPages}
        emptyMessage={t('channelPosts.empty')}
      />
    </div>
  );
}
