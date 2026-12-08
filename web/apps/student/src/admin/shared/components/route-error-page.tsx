'use client';

import { RouteError } from '@admin/shared/components/route-error';

/** Default export re-used by every dashboard segment's `error.tsx`. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} />;
}
