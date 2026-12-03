import { PageSkeleton } from '@/components/PageSkeleton';

/** Streaming skeleton for the the feedback list. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={7} />;
}
