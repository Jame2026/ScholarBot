import { PageSkeleton } from '@/components/PageSkeleton';

/** Streaming skeleton for the channel-posts list. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={5} />;
}
