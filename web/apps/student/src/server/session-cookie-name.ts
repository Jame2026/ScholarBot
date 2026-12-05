import { SESSION_COOKIE_NAME } from '@/shared/constants/route-policy'

/**
 * Resolves the session cookie name from the environment.
 *
 * Lives in `server/` because only server code may read the environment
 * (FRONTEND_ARCHITECTURE.md §3). It deliberately does **not** import `server-only`:
 * `proxy.ts` runs outside the React server environment, where that marker throws,
 * and the proxy needs the cookie name for its UX redirect. Nothing under `shared/`,
 * `features/` or `widgets/` may import this module.
 */
export function resolveSessionCookieName(): string {
  const configured = process.env.SESSION_COOKIE_NAME
  return configured && configured.length > 0 ? configured : SESSION_COOKIE_NAME
}
