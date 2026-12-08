'use client';

import { RouteError } from '@admin/shared/components/route-error';

/** LLM-usage segment error boundary (covers both the request log and feedback). */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} />;
}
