/**
 * Typed API client.
 *
 * One factory (`createApiClient`) builds the transport plus resource namespaces.
 * Everything goes through `request`, which:
 *
 * - prefixes `baseUrl`,
 * - attaches the bearer token from `getToken`,
 * - serializes `query` to snake_case params,
 * - forwards `Idempotency-Key` on retryable mutations,
 * - unwraps the `{ data, meta }` envelope,
 * - maps failures to {@link ApiError}.
 *
 * Apps never call `fetch` directly (FRONTEND_ARCHITECTURE.md §4).
 */

import { ApiError } from './errors'
import { parseSseJson, readSseStream, type SseEvent } from './sse'
import type {
  AdminListParams,
  AdminOrder,
  AdminOrderDetail,
  AdminPayment,
  AdminReasonInput,
  AdminSubscription,
  AdminSubscriptionActivateInput,
  AdminUser,
  AdminUserDetail,
  AdminUserUpdateInput,
  ApiEnvelope,
  ApiErrorBody,
  ApiMeta,
  AuthSession,
  ChannelPost,
  ChannelPostCreateInput,
  Chapter,
  EntitlementMap,
  FeedbackRow,
  Grade,
  Id,
  IngestionRun,
  IngestionRunDetail,
  Lesson,
  LessonDetail,
  LlmRequestLog,
  MeResponse,
  MessageFeedback,
  Order,
  Paginated,
  Plan,
  Refund,
  RefundInput,
  Subject,
  Subscription,
  TutorAnswer,
  TutorStreamEvent,
  UsageSummary,
} from './types'

/** A query value; arrays repeat the key, `null`/`undefined` are omitted. */
export type QueryValue =
  | string
  | number
  | boolean
  | bigint
  | null
  | undefined
  | readonly (string | number | boolean)[]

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

/** Input for creating a checkout order. */
export interface CreateOrderInput {
  plan_id: Id
  plan_price_id?: Id
  currency?: 'USD' | 'KHR'
}

/** Input for asking the tutor. */
export interface AskTutorInput {
  question: string
  lesson_id?: Id
  subject_id?: Id
  grade_id?: Id
}

/** Input for listing lessons. */
export interface ListLessonsInput {
  chapter_id?: Id
  subject_id?: Id
  grade_id?: Id
  page?: number
  per_page?: number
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
function joinUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, '')
  const suffix = path.startsWith('/') ? path : `/${path}`
  return `${base}${suffix}`
}

/** True when the body looks like the standard error envelope. */
function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as ApiErrorBody).error === 'object' &&
    (value as ApiErrorBody).error !== null &&
    typeof (value as ApiErrorBody).error.code === 'string'
  )
}

/** Build a transport-aware {@link ApiError} from a failed response. */
async function toApiError(response: Response): Promise<ApiError> {
  let parsed: unknown = null
  try {
    parsed = await response.json()
  } catch {
    // A non-JSON body (proxy error page, empty 502) still needs a usable error.
  }

  if (isErrorBody(parsed)) {
    return new ApiError(
      response.status,
      parsed.error.code,
      parsed.error.message,
      parsed.error.details,
    )
  }

  return new ApiError(
    response.status,
    response.status === 0 ? 'network_error' : `http_${response.status}`,
    response.statusText.length > 0 ? response.statusText : 'Request failed',
  )
}

/** The client plus its resource namespaces. */
export interface ApiClient {
  /** Raw request returning the unwrapped `data` payload. */
  request: <T>(method: string, path: string, options?: RequestOptions & { body?: unknown }) => Promise<T>
  get: <T>(path: string, options?: RequestOptions) => Promise<T>
  /** List request that keeps pagination metadata. */
  getList: <T>(path: string, options?: RequestOptions) => Promise<Paginated<T>>
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => Promise<T>
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => Promise<T>
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => Promise<T>
  delete: <T>(path: string, options?: RequestOptions) => Promise<T>
  auth: {
    telegramWebApp: (initData: string) => Promise<AuthSession>
    me: () => Promise<MeResponse>
    logout: () => Promise<void>
  }
  me: {
    get: () => Promise<MeResponse>
    subscription: () => Promise<Subscription | null>
    entitlements: () => Promise<EntitlementMap>
    usage: () => Promise<UsageSummary>
  }
  catalog: {
    grades: () => Promise<Grade[]>
    subjects: (gradeId?: Id) => Promise<Subject[]>
    chapters: (subjectId: Id) => Promise<Chapter[]>
    lessons: (input?: ListLessonsInput) => Promise<Paginated<Lesson>>
    lesson: (id: Id) => Promise<LessonDetail>
  }
  plans: {
    list: () => Promise<Plan[]>
  }
  orders: {
    create: (input: CreateOrderInput) => Promise<Order>
    get: (publicId: Id) => Promise<Order>
  }
  subscriptions: {
    cancel: () => Promise<Subscription>
  }
  tutor: {
    ask: (input: AskTutorInput) => Promise<TutorAnswer>
    /** Stream an answer over SSE, invoking `onEvent` per frame. */
    streamAnswer: (input: AskTutorInput, onEvent: (event: TutorStreamEvent) => void) => Promise<TutorAnswer>
  }
  feedback: {
    send: (messageId: Id, rating: 1 | -1, comment?: string) => Promise<MessageFeedback>
  }
  admin: {
    users: {
      list: (params?: AdminListParams) => Promise<Paginated<AdminUser>>
      get: (id: Id) => Promise<AdminUserDetail>
      update: (id: Id, input: AdminUserUpdateInput) => Promise<AdminUser>
    }
    subscriptions: {
      list: (params?: AdminListParams) => Promise<Paginated<AdminSubscription>>
      get: (id: Id) => Promise<AdminSubscription>
      activate: (id: Id, input: AdminSubscriptionActivateInput) => Promise<AdminSubscription>
      cancel: (id: Id, input: { reason: string }) => Promise<AdminSubscription>
    }
    orders: {
      list: (params?: AdminListParams) => Promise<Paginated<AdminOrder>>
      get: (id: Id) => Promise<AdminOrderDetail>
      refund: (id: Id, input: RefundInput) => Promise<Refund>
    }
    payments: {
      list: (params?: AdminListParams) => Promise<Paginated<AdminPayment>>
    }
    ingestionRuns: {
      list: (params?: AdminListParams) => Promise<Paginated<IngestionRun>>
      get: (id: Id) => Promise<IngestionRunDetail>
    }
    lessons: {
      list: (params?: AdminListParams) => Promise<Paginated<Lesson>>
      /** Full lesson incl. sections, for the review screen (drafts included). */
      get: (id: Id) => Promise<LessonDetail>
      review: (id: Id, input: { action: 'approve' | 'reject'; notes?: string }) => Promise<Lesson>
      publish: (id: Id, input?: AdminReasonInput) => Promise<Lesson>
    }
    channelPosts: {
      list: (params?: AdminListParams) => Promise<Paginated<ChannelPost>>
      create: (input: ChannelPostCreateInput) => Promise<ChannelPost>
      dispatch: (id: Id, input?: AdminReasonInput) => Promise<ChannelPost>
    }
    llmRequests: {
      list: (params?: AdminListParams) => Promise<Paginated<LlmRequestLog>>
    }
    feedback: {
      list: (params?: AdminListParams) => Promise<Paginated<FeedbackRow>>
    }
  }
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
  const {
    baseUrl,
    fetchImpl,
    getToken,
    headers: baseHeaders = {},
    credentials,
  } = options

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

    const token = getToken ? await getToken() : null
    const requestHeaders: Record<string, string> = {
      Accept: 'application/json',
      ...baseHeaders,
      ...headers,
    }

    if (token) requestHeaders.Authorization = `Bearer ${token}`
    if (body !== undefined) requestHeaders['Content-Type'] = 'application/json'
    if (idempotencyKey) requestHeaders['Idempotency-Key'] = idempotencyKey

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
    const token = getToken ? await getToken() : null
    const requestHeaders: Record<string, string> = {
      Accept: 'application/json',
      ...baseHeaders,
      ...requestOptions?.headers,
    }
    if (token) requestHeaders.Authorization = `Bearer ${token}`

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

  return {
    request,
    get,
    getList,
    post,
    put,
    patch,
    delete: del,
    auth: {
      telegramWebApp: (initData) => post<AuthSession>('/auth/telegram-webapp', { init_data: initData }),
      me: () => get<MeResponse>('/auth/me'),
      logout: async () => {
        await request<void>('POST', '/auth/logout')
      },
    },
    me: {
      get: () => get<MeResponse>('/me'),
      subscription: () => get<Subscription | null>('/me/subscription'),
      entitlements: () => get<EntitlementMap>('/me/entitlements'),
      usage: () => get<UsageSummary>('/me/usage'),
    },
    catalog: {
      grades: () => get<Grade[]>('/catalog/grades'),
      subjects: (gradeId) => get<Subject[]>('/catalog/subjects', { query: { grade_id: gradeId } }),
      chapters: (subjectId) => get<Chapter[]>('/catalog/chapters', { query: { subject_id: subjectId } }),
      lessons: (input = {}) =>
        getList<Lesson>('/catalog/lessons', {
          query: {
            chapter_id: input.chapter_id,
            subject_id: input.subject_id,
            grade_id: input.grade_id,
            page: input.page,
            per_page: input.per_page,
          },
        }),
      lesson: (id) => get<LessonDetail>(`/catalog/lessons/${encodeURIComponent(id)}`),
    },
    plans: {
      list: () => get<Plan[]>('/plans'),
    },
    orders: {
      create: (input) =>
        post<Order>('/orders', input, {
          // Retryable mutation: the backend dedupes on this key (CONVENTIONS.md §5).
          idempotencyKey: `order-${input.plan_id}-${input.currency ?? 'default'}-${Date.now()}`,
        }),
      get: (publicId) => get<Order>(`/orders/${encodeURIComponent(publicId)}`),
    },
    subscriptions: {
      cancel: () => post<Subscription>('/subscriptions/cancel'),
    },
    tutor: {
      ask: (input) => post<TutorAnswer>('/tutor/ask', input),
      streamAnswer: async (input, onEvent) => {
        const token = getToken ? await getToken() : null
        const response = await doFetch(joinUrl(baseUrl, '/tutor/stream'), {
          method: 'POST',
          headers: {
            Accept: 'text/event-stream',
            'Content-Type': 'application/json',
            ...baseHeaders,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(input),
          credentials,
        })

        if (!response.ok) throw await toApiError(response)

        let answer: TutorAnswer | null = null

        for await (const frame of readSseStream(response.body)) {
          const payload = parseSseJson<TutorStreamEvent>(frame.data)
          if (payload === null) continue

          onEvent(payload)
          if (payload.type === 'done') answer = payload.answer
          if (payload.type === 'error') {
            throw new ApiError(response.status, payload.code, payload.message)
          }
        }

        if (answer === null) {
          throw new ApiError(response.status, 'stream_incomplete', 'The answer stream ended early')
        }

        return answer
      },
    },
    feedback: {
      send: (messageId, rating, comment) =>
        post<MessageFeedback>('/feedback', {
          message_id: messageId,
          rating,
          ...(comment === undefined ? {} : { comment }),
        }),
    },
    admin: {
      users: {
        list: (params) => getList<AdminUser>('/admin/users', { query: adminQuery(params) }),
        get: (id) => get<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`),
        update: (id, input) => patch<AdminUser>(`/admin/users/${encodeURIComponent(id)}`, input),
      },
      subscriptions: {
        list: (params) => getList<AdminSubscription>('/admin/subscriptions', { query: adminQuery(params) }),
        get: (id) => get<AdminSubscription>(`/admin/subscriptions/${encodeURIComponent(id)}`),
        activate: (id, input) =>
          post<AdminSubscription>(`/admin/subscriptions/${encodeURIComponent(id)}/activate`, input),
        cancel: (id, input) =>
          post<AdminSubscription>(`/admin/subscriptions/${encodeURIComponent(id)}/cancel`, input),
      },
      orders: {
        list: (params) => getList<AdminOrder>('/admin/orders', { query: adminQuery(params) }),
        get: (id) => get<AdminOrderDetail>(`/admin/orders/${encodeURIComponent(id)}`),
        refund: (id, input) =>
          post<Refund>(`/admin/orders/${encodeURIComponent(id)}/refund`, input),
      },
      payments: {
        list: (params) => getList<AdminPayment>('/admin/payments', { query: adminQuery(params) }),
      },
      ingestionRuns: {
        list: (params) => getList<IngestionRun>('/admin/ingestion-runs', { query: adminQuery(params) }),
        get: (id) => get<IngestionRunDetail>(`/admin/ingestion-runs/${encodeURIComponent(id)}`),
      },
      lessons: {
        list: (params) => getList<Lesson>('/admin/lessons', { query: adminQuery(params) }),
        get: (id) => get<LessonDetail>(`/admin/lessons/${encodeURIComponent(id)}`),
        review: (id, input) =>
          post<Lesson>(`/admin/lessons/${encodeURIComponent(id)}/review`, input),
        publish: (id, input) =>
          post<Lesson>(`/admin/lessons/${encodeURIComponent(id)}/publish`, input ?? {}),
      },
      channelPosts: {
        list: (params) => getList<ChannelPost>('/admin/channel-posts', { query: adminQuery(params) }),
        create: (input) => post<ChannelPost>('/admin/channel-posts', input),
        dispatch: (id, input) =>
          post<ChannelPost>(`/admin/channel-posts/${encodeURIComponent(id)}/dispatch`, input ?? {}),
      },
      llmRequests: {
        list: (params) => getList<LlmRequestLog>('/admin/llm-requests', { query: adminQuery(params) }),
      },
      feedback: {
        list: (params) => getList<FeedbackRow>('/admin/feedback', { query: adminQuery(params) }),
      },
    },
  }
}

/** Map admin list params onto the snake_case query shape. */
function adminQuery(params: AdminListParams = {}): Record<string, QueryValue> {
  return {
    page: params.page,
    per_page: params.per_page,
    q: params.q,
    status: params.status,
    role: params.role,
    sort: params.sort,
    direction: params.direction,
  }
}

/** Re-exported for callers that need to type a raw SSE frame. */
export type { SseEvent }
