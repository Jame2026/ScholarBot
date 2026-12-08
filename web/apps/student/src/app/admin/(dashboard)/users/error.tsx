'use client';

import { RouteError } from '@admin/shared/components/route-error';

/** Users segment error boundary (retry re-renders the server component). */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} />;
}
