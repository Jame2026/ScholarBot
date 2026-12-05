import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { PageHeader } from '@/widgets/page-header';
import { ChannelPostCard, DispatchChannelPostDialog, isDispatchable, getChannelPost } from '@/features/channels-posts';
import { getTranslator } from '@/i18n/request';
import { can } from '@/shared/lib/permissions';
import { requireStaff } from '@/server/session';

export const metadata: Metadata = { title: 'Channel post' };

/** Channel post detail: full body, send state, and the dispatch action. */
export default async function ChannelPostDetailPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const session = await requireStaff();
  const t = await getTranslator();
  const post = await getChannelPost(decodeURIComponent(postId));

  if (!post) {
    notFound();
  }

  const canDispatch = can(session.role, 'dispatch_channel_posts');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={post.public_id}
        breadcrumb={
          <Link href="/channels-posts" className="hover:underline">
            {t('channelPosts.title')}
          </Link>
        }
        actions={
          canDispatch && isDispatchable(post) ? (
            <DispatchChannelPostDialog postId={post.public_id} />
          ) : (
            <span className="text-xs text-slate-500">{t('common.readOnlyRole')}</span>
          )
        }
      />
      <ChannelPostCard post={post} />
    </div>
  );
}
