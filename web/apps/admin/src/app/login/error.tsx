'use client';

import { RouteError } from '@/shared/components/route-error';

/**
 * Login segment error boundary.
 *
 * Scoped to `/login` so a failure on the sign-in screen does not fall through to
 * the dashboard shell's boundary (whose chrome assumes a session).
 */
export default function Error({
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
