import { PageSkeleton } from '@/components/PageSkeleton';

/** Streaming skeleton for the lesson content list. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={6} />;
}
