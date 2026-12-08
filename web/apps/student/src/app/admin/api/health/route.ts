import { NextResponse } from 'next/server';

import { getAdminApiBaseUrl } from '@admin/env';

/**
 * Operational health endpoint for the back-office container.
 *
 * Unauthenticated by design (load balancers cannot hold a staff session), so it
 * exposes nothing but liveness and whether configuration parsed. It never calls
 * the backend: the dashboard's own readiness must not depend on API latency, and
 * a failing backend is visible in the error boundaries instead.
 */
export async function GET(): Promise<NextResponse> {
  let configured = true;
  try {
    getAdminApiBaseUrl();
  } catch {
    configured = false;
  }

  return NextResponse.json(
    {
      status: configured ? 'ok' : 'misconfigured',
      app: 'admin',
      time: new Date().toISOString(),
    },
    {
      status: configured ? 200 : 503,
      headers: { 'cache-control': 'no-store' },
    },
  );
}
