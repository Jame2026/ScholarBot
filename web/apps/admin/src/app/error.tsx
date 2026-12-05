'use client';

import { RouteError } from '@/shared/components/route-error';

/** Root error boundary: catches errors thrown by the root layout and pages. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 px-4 py-12">
      <RouteError error={error} reset={reset} />
    </main>
  );
}
