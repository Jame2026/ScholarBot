import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

/**
 * In-process stub of the ScholarBot backend for e2e runs, shaped exactly like
 * the real API (string ids, integer minor units, `{ data }` envelope, SSE frames).
 *
 * Point the app at it with `API_BASE_URL=http://127.0.0.1:<E2E_STUB_PORT>/api/v1`.
 * It keeps a little state (lesson progress, tutor quota, the order) so flows can
 * be asserted end to end; `POST /__e2e/reset` clears it and `GET /__e2e/calls`
 * lists the progress writes the app made.
 */

const STUDENT_TOKEN = 'e2e-session-token'
const PORT = Number(process.env.E2E_STUB_PORT ?? 8080)
const STUB_MARKER = 'scholarbot-e2e-stub'

export const E2E_LOGIN = { login: '012345678', password: 'secret-pass' } as const
export const E2E_STAFF_LOGIN = { login: '099000111', password: 'staff-pass' } as const
const STAFF_TOKEN = 'e2e-staff-token'

const USER = {
  public_id: '01STUDENTSOPHEA00000000000',
  display_name: 'សុភា',
  role: 'student',
  roles: ['student'],
  grade_id: '4',
  locale: 'km',
  status: 'active',
  last_seen_at: '2026-01-01T00:00:00Z',
  created_at: '2026-01-01T00:00:00Z',
} as const

const STAFF_USER = {
  ...USER,
  public_id: '01STAFFOWNER00000000000000',
  display_name: 'Owner',
  role: 'owner',
  roles: ['student', 'owner'],
  permissions: ['dashboard:read', 'role:assign'],
} as const

const GRADES = [{ id: '4', code: 'grade_10', name_km: 'ថ្នាក់ទី១០', name_en: 'Grade 10' }]

const SUBJECTS = [
  { id: '2', code: 'math', name_km: 'គណិតវិទ្យា', name_en: 'Mathematics' },
  { id: '3', code: 'physics', name_km: 'រូបវិទ្យា', name_en: 'Physics' },
]

const CHAPTER = { id: '7', number: 1, title_km: 'សមីការ', title_en: 'Equations' }

const LESSONS = [
  {
    id: '42',
    chapter_id: '7',
    number: 1,
    title_km: 'សមីការ quadratic',
    summary_km: 'ទម្រង់ទូទៅ និងឌីស្គ្រីមីណង់។',
    status: 'published',
  },
  {
    id: '43',
    chapter_id: '7',
    number: 2,
    title_km: 'កន្សោមពិជគណិត',
    summary_km: null,
    status: 'published',
  },
]

const SECTIONS = [
  { id: '103', type: 'summary', heading_km: 'សេចក្តីសង្ខេប', body_km: 'សេចក្តីសង្ខេបនៃមេរៀន។', sort_order: 3 },
  { id: '101', type: 'text', heading_km: 'ការណែនាំ', body_km: 'ខ្លឹមសារមេរៀនអំពីសមីការ។', sort_order: 1 },
  { id: '102', type: 'exercise', heading_km: 'លំហាត់', body_km: 'ចូរដោះស្រាយ x² - 5x + 6 = 0។', sort_order: 2 },
]

const PLANS = [
  {
    id: '1',
    code: 'free',
    name_km: 'ឥតគិតថ្លៃ',
    name_en: 'Free',
    tier: 'free',
    prices: [{ id: '1', currency: 'USD', amount_minor: 0, interval: 'month', interval_count: 1 }],
    entitlements: { limits: { ai_questions_per_day: 2 }, flags: {}, status: 'plan_default' },
  },
  {
    id: '2',
    code: 'pro',
    name_km: 'ប្រូ',
    name_en: 'Pro',
    tier: 'pro',
    prices: [{ id: '2', currency: 'USD', amount_minor: 300, interval: 'month', interval_count: 1 }],
    entitlements: { limits: { ai_questions_per_day: 20 }, flags: {}, status: 'plan_default' },
  },
]

const ORDER_ID = '01JORDERE2E000000000000001'
const QR_PAYLOAD = '00020101021229300012e2e-khqr-payload'
const QUOTA_LIMIT = 2

const SOURCES = [{ lesson_id: '42', section_id: '102', lesson_title: 'សមីការ quadratic', score: 0.91 }]
export const E2E_ANSWER = 'ដោះស្រាយដោយប្រើរូបមន្ត x = (-b ± √Δ) / 2a។'

interface StubState {
  opened: Map<string, number>
  completed: Set<string>
  questionsUsed: number
  orderChecks: number
  calls: string[]
}

const state: StubState = freshState()

function freshState(): StubState {
  return { opened: new Map(), completed: new Set(), questionsUsed: 0, orderChecks: 0, calls: [] }
}

function percent(done: number, total: number): number {
  return total === 0 ? 0 : Math.floor((done * 100 + Math.floor(total / 2)) / total)
}

function progressSummary() {
  const done = LESSONS.filter((lesson) => state.completed.has(lesson.id)).length
  const unfinished = [...state.opened.entries()]
    .filter(([id]) => !state.completed.has(id))
    .sort((a, b) => b[1] - a[1])[0]
  const next = unfinished ? LESSONS.find((lesson) => lesson.id === unfinished[0]) : undefined

  return {
    completed: done,
    total: LESSONS.length,
    percent: percent(done, LESSONS.length),
    subjects: [{ subject: SUBJECTS[0], completed: done, total: LESSONS.length, percent: percent(done, LESSONS.length) }],
    continue: next
      ? {
          lesson_id: next.id,
          chapter_id: next.chapter_id,
          subject_id: '2',
          title_km: next.title_km,
          number: next.number,
          opened_at: '2026-01-01T08:00:00Z',
        }
      : null,
    completed_lesson_ids: LESSONS.filter((lesson) => state.completed.has(lesson.id)).map((l) => l.id),
  }
}

function usage() {
  return {
    key: 'ai_questions_per_day',
    limit: QUOTA_LIMIT,
    used: state.questionsUsed,
    remaining: Math.max(0, QUOTA_LIMIT - state.questionsUsed),
  }
}

function send(response: ServerResponse, status: number, data?: unknown): void {
  if (data === undefined) {
    response.writeHead(status, { 'x-e2e-stub': STUB_MARKER })
    response.end()
    return
  }
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'x-e2e-stub': STUB_MARKER,
  })
  response.end(JSON.stringify(data))
}

function problem(response: ServerResponse, status: number, code: string): void {
  send(response, status, { error: { code, message: code, details: null } })
}

function readBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    let raw = ''
    request.on('data', (chunk: Buffer) => {
      raw += chunk.toString('utf8')
    })
    request.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : null)
      } catch {
        resolve(null)
      }
    })
  })
}

function streamAnswer(response: ServerResponse): void {
  response.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
    'x-e2e-stub': STUB_MARKER,
  })
  if (state.questionsUsed >= QUOTA_LIMIT) {
    response.end(`event: error\ndata: ${JSON.stringify({ type: 'error', code: 'quota_exceeded' })}\n\n`)
    return
  }
  state.questionsUsed += 1
  const frames = [
    { type: 'sources', data: SOURCES },
    { type: 'quota', data: usage() },
    { type: 'delta', content: E2E_ANSWER },
    {
      type: 'done',
      data: { conversation_id: '01CONV', message_id: String(500 + state.questionsUsed), refused: false, degraded: false },
    },
  ]
  response.end(frames.map((frame) => `event: ${frame.type}\ndata: ${JSON.stringify(frame)}\n\n`).join(''))
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${PORT}`)
  const path = url.pathname
  const method = request.method ?? 'GET'

  if (path === '/__e2e/ping') return send(response, 200, { stub: STUB_MARKER })
  if (path === '/__e2e/calls') return send(response, 200, { calls: state.calls })
  if (path === '/__e2e/reset' && method === 'POST') {
    Object.assign(state, freshState())
    return send(response, 204)
  }

  // Public endpoints.
  if (path === '/api/v1/grades') return send(response, 200, { data: GRADES })
  if (path === '/api/v1/subjects') return send(response, 200, { data: SUBJECTS })
  if (path === '/api/v1/chapters') {
    const math = url.searchParams.get('subject_id') === '2' && url.searchParams.get('grade_id') === '4'
    return send(response, 200, { data: math ? [CHAPTER] : [] })
  }
  if (path === '/api/v1/lessons') {
    const data = url.searchParams.get('chapter_id') === '7' ? LESSONS : []
    return send(response, 200, { data, meta: { page: 1, per_page: 100, total: data.length, total_pages: 1 } })
  }
  const lessonMatch = /^\/api\/v1\/lessons\/(\d+)$/.exec(path)
  if (lessonMatch) {
    const lesson = LESSONS.find((item) => item.id === lessonMatch[1])
    return lesson ? send(response, 200, { data: { ...lesson, sections: SECTIONS } }) : problem(response, 404, 'not_found')
  }
  if (path === '/api/v1/plans') return send(response, 200, { data: PLANS })
  if (path === '/api/v1/auth/logout') {
    state.calls.push(`logout ${request.headers.authorization === `Bearer ${STAFF_TOKEN}` ? 'staff' : 'other'}`)
    return send(response, 204)
  }
  if (path === '/api/v1/auth/login' && method === 'POST') {
    const body = (await readBody(request)) as { login?: string; password?: string } | null
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString()
    if (body?.login === E2E_STAFF_LOGIN.login && body?.password === E2E_STAFF_LOGIN.password) {
      return send(response, 200, { data: { token: STAFF_TOKEN, expires_at: expiresAt, user: STAFF_USER } })
    }
    if (body?.login !== E2E_LOGIN.login || body?.password !== E2E_LOGIN.password) {
      return problem(response, 401, 'unauthorized')
    }
    return send(response, 200, { data: { token: STUDENT_TOKEN, expires_at: expiresAt, user: USER } })
  }

  if (request.headers.authorization !== `Bearer ${STUDENT_TOKEN}`) {
    return problem(response, 401, 'unauthorized')
  }

  if (path === '/api/v1/me') return send(response, 200, { data: USER })
  if (path === '/api/v1/me/subscription') return send(response, 200, { data: null })
  if (path === '/api/v1/me/progress') return send(response, 200, { data: progressSummary() })
  const progressMatch = /^\/api\/v1\/me\/lessons\/(\d+)\/(open|complete)$/.exec(path)
  if (progressMatch && method === 'POST') {
    const [, id, action] = progressMatch as unknown as [string, string, 'open' | 'complete']
    if (!LESSONS.some((lesson) => lesson.id === id)) return problem(response, 404, 'not_found')
    state.calls.push(`${action} ${id}`)
    state.opened.set(id, Date.now())
    if (action === 'open') return send(response, 204)
    state.completed.add(id)
    return send(response, 200, {
      data: { lesson_id: id, last_opened_at: '2026-01-01T08:00:00Z', completed_at: '2026-01-01T08:05:00Z' },
    })
  }
  if (path === '/api/v1/tutor/usage') return send(response, 200, { data: usage() })
  if (path === '/api/v1/tutor/stream' && method === 'POST') return streamAnswer(response)
  if (/^\/api\/v1\/tutor\/messages\/\d+\/feedback$/.test(path) && method === 'POST') {
    return send(response, 204)
  }
  if (path === '/api/v1/orders' && method === 'POST') {
    state.orderChecks = 0
    return send(response, 201, {
      data: {
        order_public_id: ORDER_ID,
        status: 'awaiting_payment',
        currency: 'USD',
        amount_minor: 300,
        expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
        provider: 'bakong',
        qr_payload: QR_PAYLOAD,
      },
    })
  }
  if (path === `/api/v1/orders/${ORDER_ID}`) {
    state.orderChecks += 1
    return send(response, 200, {
      data: {
        order_public_id: ORDER_ID,
        status: state.orderChecks > 1 ? 'paid' : 'awaiting_payment',
        currency: 'USD',
        amount_minor: 300,
        expires_at: '2026-01-01T00:15:00Z',
        provider: 'bakong',
      },
    })
  }

  problem(response, 404, 'not_found')
}

async function probeExistingStub(): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${PORT}/__e2e/ping`)
    return response.headers.get('x-e2e-stub') === STUB_MARKER
  } catch {
    return false
  }
}

let server: Server | null = null
let starting: Promise<void> | null = null

/** Starts the stub once per worker; refuses to share a port with anything but the stub. */
export function ensureStubApi(): Promise<void> {
  if (starting) return starting
  starting = new Promise<void>((resolve, reject) => {
    const instance = createServer((request, response) => {
      void handle(request, response)
    })
    instance.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EADDRINUSE') return reject(error)
      void probeExistingStub().then((isStub) =>
        isStub
          ? resolve()
          : reject(new Error(`Port ${PORT} is taken by something other than the e2e stub`)),
      )
    })
    instance.listen(PORT, '127.0.0.1', () => {
      server = instance
      resolve()
    })
  })
  return starting
}

/** Clears stub state between tests. */
export async function resetStubApi(): Promise<void> {
  await fetch(`http://127.0.0.1:${PORT}/__e2e/reset`, { method: 'POST' })
}

/** Progress writes the app made, e.g. `complete 42`. */
export async function stubCalls(): Promise<string[]> {
  const response = await fetch(`http://127.0.0.1:${PORT}/__e2e/calls`)
  return ((await response.json()) as { calls: string[] }).calls
}

export function stopStubApi(): void {
  server?.close()
  server = null
  starting = null
}

export const E2E_SESSION_TOKEN = STUDENT_TOKEN
export const E2E_SESSION_COOKIE = 'sb_session'
export const E2E_ORDER_ID = ORDER_ID
export const E2E_QR_PAYLOAD = QR_PAYLOAD
