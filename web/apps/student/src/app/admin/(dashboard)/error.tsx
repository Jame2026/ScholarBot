'use client';

import { RouteError } from '@admin/shared/components/route-error';

/** Dashboard-wide error boundary (retry re-renders the current route). */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} />;
}
