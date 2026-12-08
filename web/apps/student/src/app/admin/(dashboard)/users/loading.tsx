import { PageSkeleton } from '@admin/shared/components/page-skeleton';

/** Streaming skeleton for the users list. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={6} />;
}
