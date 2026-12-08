import { PageSkeleton } from '@admin/shared/components/page-skeleton';

/** Default export re-used by list pages whose `loading.tsx` needs 8 rows / 7 columns. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={7} />;
}
