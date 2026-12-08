'use client';

import { RouteError } from '@admin/shared/components/route-error';

/** Root error boundary: catches errors thrown by the root layout and pages. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-4 py-12">
      <RouteError error={error} reset={reset} />
    </main>
  );
}
