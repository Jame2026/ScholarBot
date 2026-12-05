/**
 * Typed API client: the transport plus the composed endpoint namespaces.
 *
 * One factory (`createApiClient`) builds the transport and hands it to each
 * endpoint module. Everything goes through `request`, which:
 *
 * - prefixes `baseUrl`,
 * - attaches the bearer token from `getToken`,
 * - serializes `query` to snake_case params,
 * - forwards `Idempotency-Key` on retryable mutations,
 * - unwraps the `{ data, meta }` envelope,
 * - maps failures to {@link ApiError} with the response's correlation ID.
 *
 * Apps never call `fetch` directly (FRONTEND_ARCHITECTURE.md §4).
 */

import { ApiError, toApiError } from './errors'
import type { ApiEnvelope, ApiMeta, Paginated } from './wire'
import { createAuthEndpoints, type AuthEndpoints } from '../endpoints/auth'
import { createAdminEndpoints, type AdminEndpoints } from '../endpoints/admin'
import { createBillingEndpoints, type BillingEndpoints } from '../endpoints/billing'
import { createLessonsEndpoints, type LessonsEndpoints } from '../endpoints/lessons'
import { createOrdersEndpoints, type OrdersEndpoints } from '../endpoints/orders'
import {
  createFeedbackEndpoints,
  createTutorEndpoints,
  type FeedbackEndpoints,
  type StreamTransport,
  type TutorEndpoints,
} from '../endpoints/tutor'

/** A query value; arrays repeat the key, `null`/`undefined` are omitted. */
export type QueryValue =
  string | number | boolean | bigint | null | undefined | readonly (string | number | boolean)[]

/** Per-request options shared by every verb. */
export interface RequestOptions {
  /** Query parameters; keys are already snake_case. */
  query?: Record<string, QueryValue>
  /** Extra headers merged over the client defaults. */
  headers?: Record<string, string>
  /** Abort signal for cancellation and timeouts. */
  signal?: AbortSignal
  /**
   * Forwarded as `Idempotency-Key` on POST/PUT/PATCH so a retried mutation
   * (orders, payments) cannot charge twice (CONVENTIONS.md §5).
   */
  idempotencyKey?: string
}

/** Options accepted by {@link createApiClient}. */
export interface ApiClientOptions {
  /** API origin including the version prefix, e.g. `https://api.example.com/api/v1`. */
  baseUrl: string
  /** Injectable fetch for tests, SSR instrumentation, or Next.js caching. */
  fetchImpl?: typeof fetch
  /**
   * Bearer token getter. Called per request so an in-memory Mini App token can
   * be refreshed without rebuilding the client. Server-side callers return the
   * session cookie value; browser callers omit it and rely on cookies.
   */
  getToken?: () => string | null | Promise<string | null>
  /** Base headers applied to every request. */
  headers?: Record<string, string>
  /** `credentials` mode, e.g. `'include'` for cookie sessions. */
  credentials?: RequestCredentials
}

/**
 * Serialize a query object into a URL search string.
 *
 * Keys are emitted **snake_case** as the API expects; arrays repeat the key
 * (`?status=a&status=b`), booleans become `true`/`false`, and empty values are
 * skipped so an unfiltered table does not send `q=`.
 */
export function serializeQuery(query: Record<string, QueryValue> = {}): string {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined) continue

    if (Array.isArray(value)) {
      for (const entry of value) params.append(key, String(entry))
      continue
    }

    if (typeof value === 'string' && value.length === 0) continue
    params.append(key, String(value))
  }

  const serialized = params.toString()
  return serialized.length > 0 ? `?${serialized}` : ''
}

/** Join a base URL and path without doubling or dropping slashes. */
export function joinUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, '')
  const suffix = path.startsWith('/') ? path : `/${path}`
  return `${base}${suffix}`
}

/**
 * The low-level verbs every endpoint module builds on.
 *
 * Kept structural so endpoint modules depend on this interface, not on the
 * factory: that is what lets `createApiClient` compose them without a cycle.
 */
export interface ApiTransport {
  /** Raw request returning the unwrapped `data` payload. */
  request: <T>(
    method: string,
    path: string,
    options?: RequestOptions & { body?: unknown },
  ) => Promise<T>
  get: <T>(path: string, options?: RequestOptions) => Promise<T>
  /** List request that keeps pagination metadata. */
  getList: <T>(path: string, options?: RequestOptions) => Promise<Paginated<T>>
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => Promise<T>
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => Promise<T>
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => Promise<T>
  delete: <T>(path: string, options?: RequestOptions) => Promise<T>
}

/** The client: the transport plus every resource namespace. */
export interface ApiClient extends ApiTransport {
  auth: AuthEndpoints
  me: BillingEndpoints['me']
  catalog: LessonsEndpoints
  plans: BillingEndpoints['plans']
  orders: OrdersEndpoints
  subscriptions: BillingEndpoints['subscriptions']
  tutor: TutorEndpoints
  feedback: FeedbackEndpoints
  admin: AdminEndpoints
}

/**
 * Create a typed API client.
 *
 * ```ts
 * const api = createApiClient({ baseUrl: '/api/v1', getToken: () => token })
 * const me = await api.me.get()
 * ```
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const { baseUrl, fetchImpl, getToken, headers: baseHeaders = {}, credentials } = options

  /**
   * Resolve `fetch` **per request**, not at creation time.
   *
   * MSW (and Next.js instrumentation) patch `globalThis.fetch` after module
   * load; capturing the original reference here would silently bypass them, so
   * the default is looked up lazily.
   */
  const doFetch: typeof fetch = (input, init) => {
    const impl = fetchImpl ?? globalThis.fetch
    if (typeof impl !== 'function') {
      throw new ApiError(0, 'network_error', 'No fetch implementation available')
    }
    return impl(input, init)
  }

  /** Build the header set for one request (auth, JSON, correlation, idempotency). */
  const buildHeaders = async (options: {
    body?: unknown
    headers?: Record<string, string>
    idempotencyKey?: string
    accept?: string
  }): Promise<Record<string, string>> => {
    const token = getToken ? await getToken() : null
    const headers: Record<string, string> = {
      Accept: options.accept ?? 'application/json',
      ...baseHeaders,
      ...options.headers,
    }

    if (token) headers.Authorization = `Bearer ${token}`
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey

    return headers
  }

  /** Perform a request and return the decoded JSON body (still enveloped). */
  const execute = async (
    method: string,
    url: string,
    init: { headers: Record<string, string>; signal?: AbortSignal; body?: string },
  ): Promise<unknown> => {
    let response: Response
    try {
      response = await doFetch(url, {
        method,
        headers: init.headers,
        body: init.body,
        signal: init.signal,
        credentials,
      })
    } catch (cause) {
      // Abort is the caller's choice, not an error; rethrow so they can branch.
      if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
      throw new ApiError(0, 'network_error', 'Could not reach the API')
    }

    if (!response.ok) throw await toApiError(response)
    if (response.status === 204) return undefined

    try {
      return await response.json()
    } catch {
      throw new ApiError(response.status, 'invalid_response', 'Response was not valid JSON')
    }
  }

  const request = async <T>(
    method: string,
    path: string,
    requestOptions: RequestOptions & { body?: unknown } = {},
  ): Promise<T> => {
    const { query, headers, signal, idempotencyKey, body } = requestOptions
    const url = joinUrl(baseUrl, path) + serializeQuery(query)
    const requestHeaders = await buildHeaders({ body, headers, idempotencyKey })

    const payload = await execute(method, url, {
      headers: requestHeaders,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    })

    // Unwrap `{ data }`. A bare payload is still returned as-is so endpoints
    // that answer without the envelope keep working.
    if (typeof payload === 'object' && payload !== null && 'data' in payload) {
      return (payload as ApiEnvelope<T>).data
    }

    return payload as T
  }

  const get = <T>(path: string, requestOptions?: RequestOptions) =>
    request<T>('GET', path, requestOptions)

  const getList = async <T>(
    path: string,
    requestOptions?: RequestOptions,
  ): Promise<Paginated<T>> => {
    const requestHeaders = await buildHeaders({
      headers: requestOptions?.headers,
      idempotencyKey: requestOptions?.idempotencyKey,
    })

    const payload = await execute(
      'GET',
      joinUrl(baseUrl, path) + serializeQuery(requestOptions?.query),
      { headers: requestHeaders, signal: requestOptions?.signal },
    )

    if (typeof payload !== 'object' || payload === null || !('data' in payload)) {
      throw new ApiError(200, 'invalid_response', 'List response is missing data')
    }

    const envelope = payload as ApiEnvelope<T[]>
    const data = Array.isArray(envelope.data) ? envelope.data : []
    const meta: ApiMeta = envelope.meta ?? {
      page: 1,
      per_page: data.length,
      total: data.length,
      total_pages: 1,
    }

    return { data, meta }
  }

  const post = <T>(path: string, body?: unknown, requestOptions?: RequestOptions) =>
    request<T>('POST', path, { ...requestOptions, body })

  const put = <T>(path: string, body?: unknown, requestOptions?: RequestOptions) =>
    request<T>('PUT', path, { ...requestOptions, body })

  const patch = <T>(path: string, body?: unknown, requestOptions?: RequestOptions) =>
    request<T>('PATCH', path, { ...requestOptions, body })

  const del = <T>(path: string, requestOptions?: RequestOptions) =>
    request<T>('DELETE', path, requestOptions)

  /** Low-level `fetch` seam for SSE bodies; see {@link StreamTransport}. */
  const openStream: StreamTransport = async (path, init) => {
    const headers = await buildHeaders({
      body: init.body,
      headers: init.headers,
      accept: 'text/event-stream',
    })

    return doFetch(joinUrl(baseUrl, path), {
      method: 'POST',
      headers,
      body: JSON.stringify(init.body),
      signal: init.signal,
      credentials,
    })
  }

  const transport: ApiTransport = {
    request,
    get,
    getList,
    post,
    put,
    patch,
    delete: del,
  }

  const billing = createBillingEndpoints(transport)

  return {
    ...transport,
    auth: createAuthEndpoints(transport),
    me: billing.me,
    catalog: createLessonsEndpoints(transport),
    plans: billing.plans,
    orders: createOrdersEndpoints(transport),
    subscriptions: billing.subscriptions,
    tutor: createTutorEndpoints(transport, openStream),
    feedback: createFeedbackEndpoints(transport),
    admin: createAdminEndpoints(transport),
  }
}
