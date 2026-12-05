import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

/**
 * Stub ScholarBot API for the Playwright suite.
 *
 * The student app renders on the server, so `page.route()` cannot satisfy its API
 * calls: those requests are issued by the Next.js process. This stub is the
 * documented "fake backend" the e2e suite runs against
 * (FRONTEND_ARCHITECTURE.md §14 — no live backend, no real payment or LLM calls).
 *
 * It deliberately does not import the API client or MSW: it reproduces only the
 * wire format the BFF consumes (`{ data, meta }` envelopes, snake_case JSON), so a
 * contract change shows up as a failing e2e rather than hiding behind shared code.
 */

const STUDENT_TOKEN = 'e2e-session-token'

/** Port the app points at by default (`API_BASE_URL` default in `src/env.ts`). */
const DEFAULT_PORT = 8080

const USER = {
  public_id: 'user_1',
  telegram_id: 1,
  telegram_username: 'student',
  first_name: 'សុភា',
  last_name: null,
  language: 'km',
  role: 'student',
  grade_id: 'grade_12',
  created_at: '2026-01-01T00:00:00Z',
} as const

const USAGE = {
  period_start: '2026-01-01T00:00:00Z',
  period_end: '2026-01-02T00:00:00Z',
  tutor_questions_used: 0,
  tutor_questions_limit: 2,
  lessons_read: 0,
  lessons_read_limit: 50,
} as const

const GRADE = {
  public_id: 'grade_12',
  code: 'G12',
  name_km: 'ថ្នាក់ទី១២',
  name_en: 'Grade 12',
  sort_order: 1,
} as const

const SUBJECT = {
  public_id: 'subject_1',
  grade_id: 'grade_12',
  code: 'MATH',
  name_km: 'គណិតវិទ្យា',
  name_en: 'Mathematics',
  icon: null,
  sort_order: 1,
} as const

const CHAPTER = {
  public_id: 'chapter_1',
  subject_id: 'subject_1',
  title_km: 'ជំពូកទី១',
  title_en: 'Chapter 1',
  sort_order: 1,
  lesson_count: 1,
} as const

const LESSON = {
  public_id: 'lesson_1',
  chapter_id: 'chapter_1',
  subject_id: 'subject_1',
  grade_id: 'grade_12',
  title_km: 'សមីការ quadratic',
  title_en: 'Quadratic equations',
  status: 'published',
  estimated_minutes: 15,
  sort_order: 1,
  published_at: '2026-01-01T00:00:00Z',
} as const

/** Deliberately out of order: the reader must sort by `sort_order`. */
const SECTIONS = [
  {
    public_id: 'section_3',
    kind: 'summary',
    title_km: 'សេចក្តីសង្ខេប',
    title_en: 'Summary',
    body_md: 'សេចក្តីសង្ខេបនៃមេរៀន។',
    sort_order: 3,
  },
  {
    public_id: 'section_1',
    kind: 'text',
    title_km: 'ការណែនាំ',
    title_en: 'Introduction',
    body_md: 'ខ្លឹមសារមេរៀនអំពីសមីការ។',
    sort_order: 1,
  },
  {
    public_id: 'section_2',
    kind: 'exercise',
    title_km: 'លំហាត់',
    title_en: 'Exercise',
    body_md: 'ចូរដោះស្រាយលំហាត់ខាងក្រោម។',
    sort_order: 2,
  },
] as const

const PLAN = {
  public_id: 'plan_1',
  code: 'premium',
  name_km: 'គម្រោងពិសេស',
  name_en: 'Premium',
  description_km: null,
  description_en: null,
  days: 30,
  is_active: true,
  prices: [
    { public_id: 'price_1', plan_id: 'plan_1', currency: 'USD', amount_minor: '499', is_active: true },
  ],
  entitlements: { ai_questions_per_day: 2 },
} as const

const ORDER = {
  public_id: 'order_1',
  plan_id: 'plan_1',
  currency: 'USD',
  amount_minor: '499',
  status: 'pending',
  payment_url: 'https://gateway.example/pay/order_1',
  qr_string: '00020101021229300012',
  expires_at: '2026-01-01T00:15:00Z',
  created_at: '2026-01-01T00:00:00Z',
  paid_at: null,
} as const

function envelope(data: unknown, meta: unknown = null): string {
  return JSON.stringify({ data, meta })
}

function json(response: ServerResponse, status: number, body: string): void {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  response.end(body)
}

function unauthorized(response: ServerResponse): void {
  json(
    response,
    401,
    JSON.stringify({ error: { code: 'unauthorized', message: 'Missing token', details: null } }),
  )
}

function notFound(response: ServerResponse): void {
  json(
    response,
    404,
    JSON.stringify({ error: { code: 'not_found', message: 'Not found', details: null } }),
  )
}

function handle(request: IncomingMessage, response: ServerResponse): void {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${DEFAULT_PORT}`)
  const path = url.pathname
  const authorized = request.headers.authorization === `Bearer ${STUDENT_TOKEN}`

  // Public endpoints: catalog and plans render before login.
  if (path === '/api/v1/catalog/grades') return json(response, 200, envelope([GRADE]))
  if (path === '/api/v1/catalog/subjects') return json(response, 200, envelope([SUBJECT]))
  if (path === '/api/v1/catalog/chapters') return json(response, 200, envelope([CHAPTER]))
  if (path === '/api/v1/catalog/lessons') {
    return json(response, 200, envelope([LESSON], { page: 1, per_page: 20, total: 1, total_pages: 1 }))
  }
  if (path === '/api/v1/catalog/lessons/lesson_1') {
    return json(response, 200, envelope({ ...LESSON, sections: SECTIONS, progress: null }))
  }
  if (path === '/api/v1/plans') return json(response, 200, envelope([PLAN]))

  if (path === '/api/v1/auth/logout') {
    response.writeHead(204)
    response.end()
    return
  }

  // Everything below is user-scoped and needs the session token.
  if (!authorized) return unauthorized(response)

  if (path === '/api/v1/me' || path === '/api/v1/auth/me') {
    return json(
      response,
      200,
      envelope({
        user: USER,
        entitlements: { ai_questions_per_day: 2 },
        subscription: null,
        usage: USAGE,
      }),
    )
  }
  if (path === '/api/v1/me/subscription') return json(response, 200, envelope(null))
  if (path === '/api/v1/me/entitlements') {
    return json(response, 200, envelope({ ai_questions_per_day: 2 }))
  }
  if (path === '/api/v1/me/usage') return json(response, 200, envelope(USAGE))

  if (path === '/api/v1/orders' && request.method === 'POST') {
    return json(response, 201, envelope(ORDER))
  }
  if (path === '/api/v1/orders/order_1') return json(response, 200, envelope(ORDER))

  if (path === '/api/v1/tutor/ask' && request.method === 'POST') {
    return json(
      response,
      200,
      envelope({
        message_id: 'msg_1',
        answer_md: 'ចម្លើយខ្លី។',
        sources: [],
        answered_at: '2026-01-01T00:00:00Z',
      }),
    )
  }

  if (path === '/api/v1/feedback') {
    return json(
      response,
      201,
      envelope({
        message_id: 'msg_1',
        rating: 1,
        comment: null,
        created_at: '2026-01-01T00:00:00Z',
      }),
    )
  }

  notFound(response)
}

let server: Server | null = null
let starting: Promise<void> | null = null

/**
 * Starts the stub API if it is not already running.
 *
 * Safe under Playwright's parallel workers: if the port is taken, another worker
 * owns the server and this call resolves immediately.
 */
export function ensureStubApi(): Promise<void> {
  if (starting) {
    return starting
  }

  starting = new Promise<void>((resolve, reject) => {
    const instance = createServer(handle)

    instance.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        // Another worker already started the stub.
        resolve()
        return
      }

      reject(error)
    })

    instance.listen(DEFAULT_PORT, '127.0.0.1', () => {
      server = instance
      resolve()
    })
  })

  return starting
}

/** Stops the stub if this worker owns it. */
export function stopStubApi(): void {
  server?.close()
  server = null
  starting = null
}

/** Session cookie value the stub accepts as a valid bearer token. */
export const E2E_SESSION_TOKEN = STUDENT_TOKEN

/** Cookie the app stores its session in. */
export const E2E_SESSION_COOKIE = 'sb_session'
