'use client';

import { RouteError } from '@admin/shared/components/route-error';

/** Order detail error boundary; retry re-fetches the order. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} />;
}
