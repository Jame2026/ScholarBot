/**
 * Server-side entry: `@scholarbot/api-client/server`.
 *
 * Import this from Server Components, Route Handlers, and Server Actions — never
 * from a client component. `server-only` makes that mistake a build error.
 */

import 'server-only'

export { createServerApiClient, type ServerApiClientOptions } from './create-server-api-client'
export { FORWARDED_REQUEST_HEADERS, getRequestHeaders, type HeaderSource } from './request-headers'
