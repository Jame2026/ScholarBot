import { okResponse } from '@/server/http'

/**
 * Liveness endpoint.
 *
 * Deliberately does not call the backend: it answers "is the Next.js process serving
 * requests", which is what a container probe needs. Backend readiness is checked by the
 * API's own `/readyz` (ARCHITECTURE.md §15).
 */
export function GET(): Response {
  return okResponse({ status: 'ok' })
}
