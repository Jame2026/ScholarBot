import { PageSkeleton } from '@/shared/components/page-skeleton';

/** Streaming skeleton for the lesson content list. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={6} />;
}
