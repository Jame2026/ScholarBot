import { PageSkeleton } from '@admin/shared/components/page-skeleton';

/** Default export re-used by list pages whose `loading.tsx` needs 10 rows / 5 columns. */
export default function Loading() {
  return <PageSkeleton rows={10} columns={5} />;
}
