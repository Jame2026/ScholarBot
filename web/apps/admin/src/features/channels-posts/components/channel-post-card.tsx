import type { ChannelPost } from '@scholarbot/api-client';

import { Card, EmptyState } from '@scholarbot/ui';

import { DateTimeText } from '@/shared/components/date-time-text';
import { DetailGrid } from '@/shared/components/detail-grid';
import { StatusBadge } from '@/shared/components/status-badge';
import { getTranslator } from '@/i18n/request';

export interface ChannelPostCardProps {
  post: ChannelPost;
}

/** Full body and send state of a channel post. */
export async function ChannelPostCard({ post }: ChannelPostCardProps) {
  const t = await getTranslator();

  return (
    <div className="flex flex-col gap-4">
      <Card title={t('channelPosts.detail.body')}>
        <p className="admin-break-anywhere whitespace-pre-wrap text-sm leading-relaxed text-slate-900">
          {post.body}
        </p>
      </Card>

      <Card title={t('channelPosts.columns.status')}>
        <DetailGrid
          fields={[
            {
              label: t('channelPosts.columns.status'),
              value: <StatusBadge area="channelPosts" status={post.status} />,
            },
            {
              label: t('channelPosts.detail.scheduledAt'),
              value: <DateTimeText value={post.scheduled_at} fallback={t('common.none')} />,
            },
            {
              label: t('channelPosts.detail.dispatchedAt'),
              value: <DateTimeText value={post.dispatched_at} fallback={t('common.none')} />,
            },
            {
              label: t('channelPosts.detail.createdAt'),
              value: <DateTimeText value={post.created_at} />,
            },
          ]}
        />
      </Card>

      {post.status === 'failed' ? <EmptyState title={t('channelPosts.dispatch.description')} /> : null}
    </div>
  );
}
