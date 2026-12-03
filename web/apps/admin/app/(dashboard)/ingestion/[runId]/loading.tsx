import { PageSkeleton } from '@/components/PageSkeleton';

/** Streaming skeleton for an ingestion run detail page. */
export default function Loading() {
  return <PageSkeleton variant="detail" />;
}
