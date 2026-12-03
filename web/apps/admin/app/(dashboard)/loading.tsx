import { PageSkeleton } from '@/components/PageSkeleton';

/** Streaming skeleton for any dashboard segment without its own loading file. */
export default function Loading() {
  return <PageSkeleton rows={10} columns={5} />;
}
