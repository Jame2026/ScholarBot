import { PageSkeleton } from '@admin/shared/components/page-skeleton';

/** Streaming skeleton for the audit trail. */
export default function Loading() {
  return <PageSkeleton rows={10} columns={5} />;
}
