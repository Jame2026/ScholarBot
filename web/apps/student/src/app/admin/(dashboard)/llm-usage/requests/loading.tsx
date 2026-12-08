import { PageSkeleton } from '@admin/shared/components/page-skeleton';

/** Streaming skeleton for the LLM request log. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={7} />;
}
