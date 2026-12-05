/**
 * Server-side API client factory.
 *
 * Server Components and Route Handlers call the API with the **incoming
 * request's** credentials relayed through {@link getRequestHeaders}. This module
 * is guarded by `server-only`: importing it into a client component is a build
 * error rather than a silent credential leak (FRONTEND_ARCHITECTURE.md §4, §13).
 */

import 'server-only'

import { createApiClient, type ApiClient, type ApiClientOptions } from '../core/fetcher'
import { getRequestHeaders, type HeaderSource } from './request-headers'

/** Options for {@link createServerApiClient}. */
export interface ServerApiClientOptions {
  /** API origin including the version prefix, e.g. `https://api.example.com/api/v1`. */
  baseUrl: string
  /** The incoming request headers (`await headers()`), relayed as an allow-list. */
  requestHeaders?: HeaderSource
  /** Static headers for this client, e.g. `{ 'X-Client': 'scholarbot-admin' }`. */
  headers?: Record<string, string>
  /**
   * Next.js cache mode for the fetch calls.
   *
   * Defaults to `'no-store'`: a server client usually carries a student's session,
   * and user-specific data must never be cached (FRONTEND_ARCHITECTURE.md §4).
   * Anonymous catalog/plan clients may opt into `'force-cache'` and rely on tags.
   */
  cache?: RequestCache
  /** Injectable fetch for tests. */
  fetchImpl?: typeof fetch
  /** Bearer token getter, for flows that hold a token rather than a cookie. */
  getToken?: ApiClientOptions['getToken']
}

/**
 * Create an API client bound to the current server request.
 *
 * ```ts
 * // server component
 * const api = createServerApiClient({
 *   baseUrl: env.API_BASE_URL,
 *   requestHeaders: await headers(),
 * })
 * const me = await api.me.get()
 * ```
 */
export function createServerApiClient(options: ServerApiClientOptions): ApiClient {
  const { baseUrl, requestHeaders, headers = {}, cache = 'no-store', fetchImpl, getToken } = options

  return createApiClient({
    baseUrl,
    getToken,
    credentials: 'include',
    headers: { ...getRequestHeaders(requestHeaders), ...headers },
    fetchImpl: (input, init) => (fetchImpl ?? fetch)(input, { ...init, cache }),
  })
}
