'use client';

import { RouteError } from '@/shared/components/route-error';

/** User detail error boundary. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} />;
}
