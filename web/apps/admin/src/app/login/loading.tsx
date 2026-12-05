import { Skeleton } from '@scholarbot/ui';

/** Streaming skeleton for the login screen (the form is the whole page). */
export default function Loading() {
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 px-4 py-12">
      <div aria-busy="true" aria-live="polite" className="w-full max-w-sm">
        <Skeleton variant="rect" className="h-72 w-full" />
      </div>
    </main>
  );
}
