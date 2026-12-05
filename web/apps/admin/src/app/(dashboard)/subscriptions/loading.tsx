import { PageSkeleton } from '@/shared/components/page-skeleton';

/** Streaming skeleton for the subscriptions list. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={6} />;
}
