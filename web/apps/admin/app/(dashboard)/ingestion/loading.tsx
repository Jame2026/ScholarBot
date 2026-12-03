import { PageSkeleton } from '@/components/PageSkeleton';

/** Streaming skeleton for the ingestion runs list. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={6} />;
}
