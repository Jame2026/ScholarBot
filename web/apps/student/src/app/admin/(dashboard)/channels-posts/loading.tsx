import { PageSkeleton } from '@admin/shared/components/page-skeleton';

/** Streaming skeleton for the channel-posts list. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={5} />;
}
