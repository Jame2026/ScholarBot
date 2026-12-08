import { PageSkeleton } from '@admin/shared/components/page-skeleton';

/** Default export re-used by every detail page's `loading.tsx`. */
export default function Loading() {
  return <PageSkeleton variant="detail" />;
}
