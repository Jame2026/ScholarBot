import { PageSkeleton } from '@admin/shared/components/page-skeleton';

/** Streaming skeleton shared by the LLM usage sub-segments. */
export default function Loading() {
  return <PageSkeleton rows={8} columns={7} />;
}
