import { PageSkeleton } from '@/shared/components/page-skeleton';

/** Streaming skeleton for an ingestion run detail page. */
export default function Loading() {
  return <PageSkeleton variant="detail" />;
}
