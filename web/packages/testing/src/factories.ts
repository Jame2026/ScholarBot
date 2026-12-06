/**
 * Typed fixture factories.
 *
 * Every factory returns a value typed by `@scholarbot/api-client`, so renaming a
 * wire field breaks these fixtures at compile time instead of silently feeding
 * tests a shape the API never sends (FRONTEND_ARCHITECTURE.md §14). Overrides are
 * shallow — pass the nested value you want, not a partial of it.
 */

import type {
  AdminListParams,
  AdminOrder,
  AdminOrderDetail,
  AdminPayment,
  AdminSubscription,
  AdminUser,
  AdminLesson,
  AdminLessonDetail,
  AdminOverview,
  ApiMeta,
  AuditLog,
  ChannelPost,
  Chapter,
  Checkout,
  EntitlementMap,
  FeedbackRow,
  Grade,
  IngestionRun,
  IngestionRunDetail,
  IngestionRunItem,
  Lesson,
  LessonDetail,
  LessonSection,
  LlmRequestLog,
  MeResponse,
  Order,
  Plan,
  PlanPrice,
  ProgressSummary,
  Refund,
  Subject,
  Subscription,
  TutorAnswer,
  TutorSource,
  UsageSummary,
  User,
} from '@scholarbot/api-client'

import { khmerLongText } from './fixtures/khmer'

/** Pagination metadata used by every list fixture. */
export const meta: ApiMeta = { page: 1, per_page: 20, total: 3, total_pages: 1 }

/** Query params for an admin list, for keys and URL assertions. */
export const adminListParams: AdminListParams = { page: 1, per_page: 20, q: 'sophea' }

/** Build a grade (defaults to grade 10). */
export function makeGrade(overrides: Partial<Grade> = {}): Grade {
  return {
    id: '4',
    code: 'grade_10',
    name_km: 'ថ្នាក់ទី១០',
    name_en: 'Grade 10',
    ...overrides,
  }
}

/** Build a subject (defaults to mathematics). */
export function makeSubject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: '2',
    code: 'mathematics',
    name_km: 'គណិតវិទ្យា',
    name_en: 'Mathematics',
    ...overrides,
  }
}

/** Build a chapter (defaults to quadratic equations). */
export function makeChapter(overrides: Partial<Chapter> = {}): Chapter {
  return {
    id: '7',
    number: 1,
    title_km: 'សមីការដឺក្រេទីពីរ',
    title_en: 'Quadratic equations',
    ...overrides,
  }
}

/** Build a published lesson summary. */
export function makeLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: '42',
    chapter_id: makeChapter().id,
    number: 2,
    title_km: 'សេចក្តីផ្តើមសមីការដឺក្រេទីពីរ',
    summary_km: 'ទម្រង់ទូទៅ និងឌីស្គ្រីមីណង់។',
    status: 'published',
    ...overrides,
  }
}

/** Build one structured lesson section. */
export function makeLessonSection(overrides: Partial<LessonSection> = {}): LessonSection {
  return {
    id: '101',
    type: 'text',
    heading_km: 'និយមន័យ',
    body_km: khmerLongText,
    sort_order: 1,
    ...overrides,
  }
}

/** Build a lesson with its sections. */
export function makeLessonDetail(overrides: Partial<LessonDetail> = {}): LessonDetail {
  return {
    ...makeLesson(),
    sections: [makeLessonSection()],
    ...overrides,
  }
}

/** Build a plan price (amount in minor units). */
export function makePlanPrice(overrides: Partial<PlanPrice> = {}): PlanPrice {
  return {
    id: '4',
    currency: 'USD',
    amount_minor: 500,
    interval: 'month',
    interval_count: 1,
    ...overrides,
  }
}

/** Build resolved entitlements. */
export function makeEntitlements(overrides: Partial<EntitlementMap> = {}): EntitlementMap {
  return {
    limits: { ai_questions_per_day: 30 },
    flags: { channel_access: true },
    scopes: { lesson_access: 'full' },
    status: 'active',
    ...overrides,
  }
}

/** Build a purchasable plan. */
export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: '2',
    code: 'pro',
    name_km: 'គម្រោង Pro',
    name_en: 'Pro',
    tier: 'pro',
    prices: [makePlanPrice()],
    entitlements: makeEntitlements({ status: 'plan_default' }),
    ...overrides,
  }
}

/** Build the caller's profile (`GET /me`). */
export function makeUser(overrides: Partial<User> = {}): User {
  return {
    public_id: '01STUDENTSOKHA000000000000',
    display_name: 'សុខា',
    role: 'student',
    roles: ['student'],
    grade_id: makeGrade().id,
    locale: 'km',
    status: 'active',
    last_seen_at: '2025-01-15T09:00:00Z',
    created_at: '2024-11-01T09:00:00Z',
    ...overrides,
  }
}

/** Build an active subscription. */
export function makeSubscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    public_id: '01SUBACTIVE000000000000000',
    plan_id: makePlan().id,
    plan_price_id: makePlanPrice().id,
    status: 'active',
    current_period_start: '2025-01-01T00:00:00Z',
    current_period_end: '2025-02-01T00:00:00Z',
    cancel_at_period_end: false,
    grace_until: null,
    ...overrides,
  }
}

/** Build today's tutor quota. */
export function makeUsage(overrides: Partial<UsageSummary> = {}): UsageSummary {
  return {
    key: 'ai_questions_per_day',
    limit: 5,
    used: 2,
    remaining: 3,
    ...overrides,
  }
}

/** Build the `GET /me` response (the profile). */
export function makeMe(overrides: Partial<MeResponse> = {}): MeResponse {
  return makeUser(overrides)
}

/** Build own lesson progress with a lesson to continue. */
export function makeProgressSummary(overrides: Partial<ProgressSummary> = {}): ProgressSummary {
  return {
    completed: 9,
    total: 12,
    percent: 75,
    subjects: [{ subject: makeSubject(), completed: 9, total: 12, percent: 75 }],
    continue: {
      lesson_id: makeLesson().id,
      chapter_id: makeChapter().id,
      subject_id: makeSubject().id,
      title_km: makeLesson().title_km,
      number: makeLesson().number,
      opened_at: '2025-01-15T09:30:00Z',
    },
    completed_lesson_ids: ['41'],
    ...overrides,
  }
}

/** Build a new KHQR checkout. */
export function makeCheckout(overrides: Partial<Checkout> = {}): Checkout {
  return {
    order_public_id: '01ORDERPENDING000000000001',
    status: 'awaiting_payment',
    currency: 'USD',
    amount_minor: 500,
    expires_at: '2025-01-15T11:00:00Z',
    provider: 'bakong',
    qr_payload: '00020101021229370016ABA0000000010203',
    method: 'khqr',
    ...overrides,
  }
}

/** Build an order status (the checkout polling payload). */
export function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    order_public_id: '01ORDERPENDING000000000001',
    status: 'awaiting_payment',
    currency: 'USD',
    amount_minor: 500,
    expires_at: '2025-01-15T11:00:00Z',
    provider: 'bakong',
    ...overrides,
  }
}

/** Build a cited lesson source. */
export function makeTutorSource(overrides: Partial<TutorSource> = {}): TutorSource {
  return {
    lesson_id: makeLesson().id,
    section_id: makeLessonSection().id,
    lesson_title: makeLesson().title_km,
    score: 0.92,
    ...overrides,
  }
}

/** Build a tutor answer with Khmer content. */
export function makeTutorAnswer(overrides: Partial<TutorAnswer> = {}): TutorAnswer {
  return {
    conversation_id: '01CONVERSATION000000000001',
    message_id: '501',
    content: `សមីការដឺក្រេទីពីរ គឺជាសមីការដែលមានទម្រង់ ax² + bx + c = 0។\n\n${khmerLongText}`,
    sources: [makeTutorSource()],
    quota: makeUsage(),
    refused: false,
    degraded: false,
    ...overrides,
  }
}

/** Build an admin-visible user row. */
export function makeAdminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    public_id: '01JUSERDARA000000000000000',
    display_name: 'Dara Sok',
    role: 'student',
    roles: ['student'],
    grade_id: '4',
    locale: 'km',
    status: 'active',
    last_seen_at: '2025-01-15T09:30:00Z',
    created_at: '2024-12-01T09:00:00Z',
    ...overrides,
  }
}

/** Build an admin-visible subscription row. */
export function makeAdminSubscription(
  overrides: Partial<AdminSubscription> = {},
): AdminSubscription {
  return {
    public_id: '01JSUBACTIVE00000000000000',
    plan_id: '2',
    plan_price_id: '2',
    status: 'active',
    current_period_start: '2025-01-01T00:00:00Z',
    current_period_end: '2025-02-01T00:00:00Z',
    cancel_at_period_end: false,
    grace_until: null,
    ...overrides,
  }
}

/** Build an admin-visible order row (defaults to a paid order). */
export function makeAdminOrder(overrides: Partial<AdminOrder> = {}): AdminOrder {
  return {
    order_public_id: '01JORDERPAID00000000000000',
    status: 'paid',
    currency: 'USD',
    amount_minor: 300,
    expires_at: '2025-01-15T11:00:00Z',
    created_at: '2025-01-15T10:00:00Z',
    ...overrides,
  }
}

/** Build a paid KHQR payment. */
export function makeAdminPayment(overrides: Partial<AdminPayment> = {}): AdminPayment {
  return {
    id: '1',
    provider: 'khqr',
    provider_ref: 'khqr_99481203',
    method: 'khqr',
    currency: 'USD',
    amount_minor: 300,
    status: 'paid',
    paid_at: '2025-01-15T10:02:00Z',
    ...overrides,
  }
}

/** Build a recorded refund. */
export function makeRefund(overrides: Partial<Refund> = {}): Refund {
  return {
    id: '1',
    amount_minor: 300,
    reason: 'Duplicate charge reported by the student',
    status: 'succeeded',
    provider_ref: null,
    created_at: '2025-01-15T12:00:00Z',
    ...overrides,
  }
}

/** Build an order detail with its money trail. */
export function makeAdminOrderDetail(overrides: Partial<AdminOrderDetail> = {}): AdminOrderDetail {
  return {
    ...makeAdminOrder(),
    user_public_id: makeAdminUser().public_id,
    payments: [makeAdminPayment()],
    refunds: [makeRefund()],
    ...overrides,
  }
}

/** Build one document row inside an ingestion run. */
export function makeIngestionRunItem(overrides: Partial<IngestionRunItem> = {}): IngestionRunItem {
  return {
    id: '1',
    source_document_id: '1',
    status: 'created',
    message: null,
    created_at: '2025-01-14T01:00:05Z',
    ...overrides,
  }
}

/** Build an ingestion run (defaults to a partial run). */
export function makeIngestionRun(overrides: Partial<IngestionRun> = {}): IngestionRun {
  return {
    id: '1',
    status: 'partial',
    documents_seen: 10,
    created: 6,
    updated: 2,
    unchanged: 1,
    skipped: 1,
    error_summary: 'chapter9.pdf is not a .docx',
    started_at: '2025-01-14T01:00:00Z',
    finished_at: '2025-01-14T01:00:14Z',
    duration_ms: 14000,
    ...overrides,
  }
}

/** Build an ingestion run detail with its items. */
export function makeIngestionRunDetail(
  overrides: Partial<IngestionRunDetail> = {},
): IngestionRunDetail {
  return {
    run: makeIngestionRun(),
    items: [
      makeIngestionRunItem(),
      makeIngestionRunItem({ id: '2', source_document_id: '2', status: 'skipped', message: 'not a .docx' }),
    ],
    ...overrides,
  }
}

/** Build a scheduled channel post. */
export function makeChannelPost(overrides: Partial<ChannelPost> = {}): ChannelPost {
  return {
    id: '1',
    kind: 'daily_question',
    body_km: 'សួស្តីសិស្សទាំងអស់! មេរៀនថ្មីអំពីសមីការដឺក្រេទីពីរ បានចេញផ្សាយហើយ។',
    status: 'scheduled',
    scheduled_at: '2025-01-16T08:00:00Z',
    sent_at: null,
    created_at: '2025-01-15T08:00:00Z',
    ...overrides,
  }
}

/** Build one LLM request log row. */
export function makeLlmRequestLog(overrides: Partial<LlmRequestLog> = {}): LlmRequestLog {
  return {
    id: '1',
    provider: 'fake',
    model: 'tutor-model',
    prompt_version: 'tutor_answer.v3.km',
    input_tokens: 1200,
    output_tokens: 320,
    cost_micro_usd: 2400,
    latency_ms: 2400,
    status: 'succeeded',
    error: null,
    created_at: '2025-01-15T10:05:00Z',
    ...overrides,
  }
}

/** Build a student feedback row. */
export function makeFeedbackRow(overrides: Partial<FeedbackRow> = {}): FeedbackRow {
  return {
    id: '1',
    message_id: makeTutorAnswer().message_id,
    rating: 'up',
    comment: 'ពន្យល់បានច្បាស់ណាស់',
    content: 'សមីការដឺក្រេទីពីរ មានទម្រង់ ax² + bx + c = 0។',
    created_at: '2025-01-15T10:06:00Z',
    ...overrides,
  }
}

/** Build an audit log row for a money-moving action. */
export function makeAuditLog(overrides: Partial<AuditLog> = {}): AuditLog {
  return {
    id: '1',
    actor_public_id: '01JSTAFF000000000000000000',
    action: 'order.refunded',
    subject_type: 'order',
    subject_id: makeAdminOrder().order_public_id,
    metadata: { amount_minor: 300, reason: 'Duplicate charge' },
    created_at: '2025-01-15T12:05:00Z',
    ...overrides,
  }
}

/** Build the dashboard counters. */
export function makeAdminOverview(overrides: Partial<AdminOverview> = {}): AdminOverview {
  return {
    users: { total: 120, students: 112, admins: 8 },
    subscriptions: { active: 40, pending: 2, past_due: 1, canceled: 5, expired: 9 },
    payments: { paid_orders: 52, awaiting_payment_orders: 3, expired_orders: 7 },
    catalog: { published_lessons: 80, draft_lessons: 6 },
    ai: { requests_today: 140, failed_today: 2 },
    recent_audit_logs: [makeAuditLog()],
    ...overrides,
  }
}

/** Build a lesson as reviewers see it (defaults to a draft). */
export function makeAdminLesson(overrides: Partial<AdminLesson> = {}): AdminLesson {
  return {
    id: '1',
    chapter_id: '1',
    number: 1,
    title_km: 'សមីការដឺក្រេទីពីរ',
    summary_km: 'ដោះស្រាយសមីការដឺក្រេទីពីរ',
    status: 'draft',
    ...overrides,
  }
}

/** Build a lesson with its sections for the review preview. */
export function makeAdminLessonDetail(overrides: Partial<AdminLessonDetail> = {}): AdminLessonDetail {
  return {
    ...makeAdminLesson(),
    sections: [
      { id: '1', type: 'text', heading_km: 'និយមន័យ', body_km: 'ax² + bx + c = 0 ដែល a ≠ 0។', sort_order: 1 },
      { id: '2', type: 'example', heading_km: 'ឧទាហរណ៍', body_km: 'x² - 4x + 3 = 0', sort_order: 2 },
    ],
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// Canonical instances
//
// The handlers answer from these, so the mock surface and the factories cannot
// drift apart. Tests that need one variation should call the factory instead.
// ---------------------------------------------------------------------------

export const grade: Grade = makeGrade()

export const grades: Grade[] = [
  makeGrade({ id: '6', code: 'grade_12', name_km: 'ថ្នាក់ទី១២', name_en: 'Grade 12' }),
  makeGrade({ id: '5', code: 'grade_11', name_km: 'ថ្នាក់ទី១១', name_en: 'Grade 11' }),
  grade,
]

export const subject: Subject = makeSubject()

export const subjects: Subject[] = [
  subject,
  makeSubject({ id: '3', code: 'physics', name_km: 'រូបវិទ្យា', name_en: 'Physics' }),
  makeSubject({ id: '1', code: 'khmer', name_km: 'អក្សរសាស្ត្រខ្មែរ', name_en: 'Khmer Literature' }),
]

export const chapter: Chapter = makeChapter()

export const chapters: Chapter[] = [
  chapter,
  makeChapter({ id: '8', number: 2, title_km: 'អនុគមន៍', title_en: 'Functions' }),
]

export const lesson: Lesson = makeLesson()

export const lessons: Lesson[] = [
  makeLesson({ id: '41', number: 1, title_km: 'កន្សោមពិជគណិត', summary_km: null }),
  lesson,
  makeLesson({ id: '43', number: 3, title_km: 'រូបមន្តសមីការដឺក្រេទីពីរ', summary_km: null }),
]

export const lessonSections: LessonSection[] = [
  makeLessonSection(),
  makeLessonSection({
    id: '102',
    type: 'example',
    heading_km: 'ឧទាហរណ៍',
    body_km: 'ដោះស្រាយ x² - 5x + 6 = 0។ ចម្លើយគឺ x = 2 ឬ x = 3។',
    sort_order: 2,
  }),
  makeLessonSection({
    id: '103',
    type: 'exercise',
    heading_km: 'លំហាត់',
    body_km: 'ដោះស្រាយ x² - 7x + 12 = 0។',
    sort_order: 3,
  }),
  makeLessonSection({
    id: '104',
    type: 'summary',
    heading_km: 'សេចក្តីសង្ខេប',
    body_km: 'រូបមន្ត៖ x = (-b ± √Δ) / 2a។',
    sort_order: 4,
  }),
]

export const lessonDetail: LessonDetail = makeLessonDetail({ sections: lessonSections })

export const planPrices: PlanPrice[] = [makePlanPrice()]

export const entitlements: EntitlementMap = makeEntitlements()

export const plan: Plan = makePlan()

export const plans: Plan[] = [
  makePlan({
    id: '1',
    code: 'free',
    name_km: 'ឥតគិតថ្លៃ',
    name_en: 'Free',
    tier: 'free',
    prices: [makePlanPrice({ id: '1', amount_minor: 0 })],
    entitlements: makeEntitlements({
      limits: { ai_questions_per_day: 5 },
      flags: { channel_access: false },
      scopes: { lesson_access: 'basic' },
      status: 'plan_default',
    }),
  }),
  plan,
]

export const user: User = makeUser()

export const subscription: Subscription = makeSubscription()

export const usage: UsageSummary = makeUsage()

export const me: MeResponse = makeMe()

export const progressSummary: ProgressSummary = makeProgressSummary()

export const checkout: Checkout = makeCheckout()

export const order: Order = makeOrder()

export const tutorSource: TutorSource = makeTutorSource()

export const tutorAnswer: TutorAnswer = makeTutorAnswer()

export const adminUser: AdminUser = makeAdminUser()

export const adminUsers: AdminUser[] = [
  adminUser,
  makeAdminUser({
    public_id: '01JUSERCHANTHA000000000000',
    display_name: 'Chantha',
    role: 'support',
    roles: ['student', 'support'],
    grade_id: null,
    locale: 'en',
    status: 'blocked',
    last_seen_at: null,
    created_at: '2024-10-01T09:00:00Z',
  }),
]

export const adminSubscription: AdminSubscription = makeAdminSubscription()

export const adminOrder: AdminOrder = makeAdminOrder()

export const adminPayment: AdminPayment = makeAdminPayment()

export const refund: Refund = makeRefund()

export const adminOrderDetail: AdminOrderDetail = makeAdminOrderDetail()

export const ingestionRunItem: IngestionRunItem = makeIngestionRunItem()

export const ingestionRun: IngestionRun = makeIngestionRun()

export const ingestionRunDetail: IngestionRunDetail = makeIngestionRunDetail()

export const channelPost: ChannelPost = makeChannelPost()

export const llmRequestLog: LlmRequestLog = makeLlmRequestLog()

export const feedbackRow: FeedbackRow = makeFeedbackRow()

export const auditLog: AuditLog = makeAuditLog()

export const auditLogs: AuditLog[] = [auditLog]

export const adminOverview: AdminOverview = makeAdminOverview()

export const adminLessons: AdminLesson[] = [
  makeAdminLesson(),
  makeAdminLesson({ id: '2', number: 2, title_km: 'អនុគមន៍', status: 'published' }),
]

export const adminLessonDetail: AdminLessonDetail = makeAdminLessonDetail()
