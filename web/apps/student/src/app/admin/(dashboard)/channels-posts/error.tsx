'use client';

import { RouteError } from '@admin/shared/components/route-error';

/** Channel-posts segment error boundary. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} />;
}
