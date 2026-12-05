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
  AdminUserDetail,
  ApiMeta,
  AuditLog,
  ChannelPost,
  Chapter,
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

/** Build a grade (defaults to grade 12). */
export function makeGrade(overrides: Partial<Grade> = {}): Grade {
  return {
    public_id: 'grd_012',
    code: 'grade_12',
    name_km: 'ថ្នាក់ទី ១២',
    name_en: 'Grade 12',
    sort_order: 12,
    ...overrides,
  }
}

/** Build a subject (defaults to mathematics in grade 12). */
export function makeSubject(overrides: Partial<Subject> = {}): Subject {
  return {
    public_id: 'sub_math',
    grade_id: makeGrade().public_id,
    code: 'mathematics',
    name_km: 'គណិតវិទ្យា',
    name_en: 'Mathematics',
    icon: 'calculator',
    sort_order: 1,
    ...overrides,
  }
}

/** Build a chapter (defaults to quadratic equations). */
export function makeChapter(overrides: Partial<Chapter> = {}): Chapter {
  return {
    public_id: 'chp_quadratic',
    subject_id: makeSubject().public_id,
    title_km: 'សមីការដឺក្រេទីពីរ',
    title_en: 'Quadratic equations',
    sort_order: 1,
    lesson_count: 3,
    ...overrides,
  }
}

/** Build a published lesson. */
export function makeLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    public_id: 'lsn_quadratic_01',
    chapter_id: makeChapter().public_id,
    subject_id: makeSubject().public_id,
    grade_id: makeGrade().public_id,
    title_km: 'សេចក្តីផ្តើមសមីការដឺក្រេទីពីរ',
    title_en: 'Introduction to quadratic equations',
    status: 'published',
    estimated_minutes: 12,
    sort_order: 1,
    published_at: '2025-01-10T08:00:00Z',
    ...overrides,
  }
}

/** Build one structured lesson section. */
export function makeLessonSection(overrides: Partial<LessonSection> = {}): LessonSection {
  return {
    public_id: 'sec_01',
    kind: 'text',
    title_km: 'និយមន័យ',
    title_en: 'Definition',
    body_md: khmerLongText,
    sort_order: 1,
    ...overrides,
  }
}

/** Build a lesson with sections and reading progress. */
export function makeLessonDetail(overrides: Partial<LessonDetail> = {}): LessonDetail {
  return {
    ...makeLesson(),
    sections: [makeLessonSection()],
    progress: { completed: false, scroll_position: 0.25 },
    ...overrides,
  }
}

/** Build a plan price in one currency (amount in minor units). */
export function makePlanPrice(overrides: Partial<PlanPrice> = {}): PlanPrice {
  return {
    public_id: 'prc_premium_usd',
    // Literal, not `makePlan().public_id`: `makePlan` builds prices, so calling it
    // here would recurse forever.
    plan_id: 'pln_premium',
    currency: 'USD',
    amount_minor: 299,
    is_active: true,
    ...overrides,
  }
}

/** Build an entitlement map. */
export function makeEntitlements(overrides: EntitlementMap = {}): EntitlementMap {
  return {
    'tutor.questions_per_day': 50,
    'lessons.full_access': true,
    'lessons.offline': true,
    'tutor.sources': true,
    ...overrides,
  }
}

/** Build a purchasable plan. */
export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    public_id: 'pln_premium',
    code: 'premium_monthly',
    name_km: 'កញ្ចប់សមាជិកប្រចាំខែ',
    name_en: 'Monthly membership',
    description_km: 'មេរៀនពេញលេញ និងសំណួរគ្រូ AI ៥០ ក្នុងមួយថ្ងៃ។',
    description_en: 'Full lessons and 50 AI tutor questions per day.',
    days: 30,
    is_active: true,
    prices: [makePlanPrice()],
    entitlements: makeEntitlements(),
    ...overrides,
  }
}

/** Build a user account. */
export function makeUser(overrides: Partial<User> = {}): User {
  return {
    public_id: 'usr_sophea',
    telegram_id: 123456789,
    telegram_username: 'sophea_study',
    first_name: 'Sophea',
    last_name: 'Chan',
    language: 'km',
    role: 'student',
    grade_id: makeGrade().public_id,
    created_at: '2024-11-01T09:00:00Z',
    ...overrides,
  }
}

/** Build an active subscription. */
export function makeSubscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    public_id: 'sub_active_01',
    user_id: makeUser().public_id,
    plan_id: makePlan().public_id,
    plan_code: makePlan().code,
    status: 'active',
    started_at: '2025-01-01T00:00:00Z',
    current_period_end: '2025-02-01T00:00:00Z',
    cancel_at_period_end: false,
    ...overrides,
  }
}

/** Build a daily quota snapshot (Asia/Phnom_Penh day boundary). */
export function makeUsage(overrides: Partial<UsageSummary> = {}): UsageSummary {
  return {
    period_start: '2025-01-15T00:00:00+07:00',
    period_end: '2025-01-16T00:00:00+07:00',
    tutor_questions_used: 7,
    tutor_questions_limit: 50,
    lessons_read: 3,
    lessons_read_limit: 100,
    ...overrides,
  }
}

/** Build the `GET /me` response. */
export function makeMe(overrides: Partial<MeResponse> = {}): MeResponse {
  return {
    user: makeUser(),
    entitlements: makeEntitlements(),
    subscription: makeSubscription(),
    usage: makeUsage(),
    ...overrides,
  }
}

/** Build a pending checkout order. */
export function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    public_id: 'ord_pending_01',
    plan_id: makePlan().public_id,
    currency: 'USD',
    amount_minor: 299,
    status: 'pending',
    payment_url: 'https://pay.example.com/session/ord_pending_01',
    qr_string: '00020101021229370016ABA0000000010203',
    expires_at: '2025-01-15T11:00:00Z',
    created_at: '2025-01-15T10:00:00Z',
    paid_at: null,
    ...overrides,
  }
}

/** Build a cited lesson source. */
export function makeTutorSource(overrides: Partial<TutorSource> = {}): TutorSource {
  return {
    lesson_id: makeLesson().public_id,
    lesson_title_km: makeLesson().title_km,
    lesson_title_en: makeLesson().title_en,
    section_id: makeLessonSection().public_id,
    score: 0.92,
    ...overrides,
  }
}

/** Build a completed tutor answer with Khmer Markdown. */
export function makeTutorAnswer(overrides: Partial<TutorAnswer> = {}): TutorAnswer {
  return {
    message_id: 'msg_01',
    answer_md: `សមីការដឺក្រេទីពីរ គឺជាសមីការដែលមានទម្រង់ $ax^2 + bx + c = 0$។\n\n${khmerLongText}`,
    sources: [makeTutorSource()],
    answered_at: '2025-01-15T10:05:00Z',
    ...overrides,
  }
}

/** Build an admin-visible user row. */
export function makeAdminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    public_id: 'usr_admin_view',
    telegram_id: 987654321,
    telegram_username: 'dara_grade12',
    first_name: 'Dara',
    last_name: 'Sok',
    language: 'km',
    role: 'student',
    status: 'active',
    grade_id: makeGrade().public_id,
    created_at: '2024-12-01T09:00:00Z',
    updated_at: '2025-01-14T09:00:00Z',
    last_seen_at: '2025-01-15T09:30:00Z',
    ...overrides,
  }
}

/** Build an admin-visible subscription row. */
export function makeAdminSubscription(
  overrides: Partial<AdminSubscription> = {},
): AdminSubscription {
  return {
    public_id: 'sub_active_01',
    user_id: makeAdminUser().public_id,
    user_name: 'Dara Sok',
    plan_id: makePlan().public_id,
    plan_code: makePlan().code,
    status: 'active',
    started_at: '2025-01-01T00:00:00Z',
    current_period_end: '2025-02-01T00:00:00Z',
    cancel_at_period_end: false,
    created_at: '2025-01-01T00:00:00Z',
    ...overrides,
  }
}

/** Build an admin-visible order row (defaults to a paid order). */
export function makeAdminOrder(overrides: Partial<AdminOrder> = {}): AdminOrder {
  return {
    public_id: 'ord_pending_01',
    user_id: makeAdminUser().public_id,
    user_name: 'Dara Sok',
    plan_id: makePlan().public_id,
    plan_code: makePlan().code,
    currency: 'USD',
    amount_minor: 299,
    status: 'paid',
    created_at: '2025-01-15T10:00:00Z',
    paid_at: '2025-01-15T10:02:00Z',
    ...overrides,
  }
}

/** Build a succeeded payment row. */
export function makeAdminPayment(overrides: Partial<AdminPayment> = {}): AdminPayment {
  return {
    public_id: 'pay_01',
    order_id: makeAdminOrder().public_id,
    provider: 'aba',
    provider_ref: 'ABA-2025-000123',
    currency: 'USD',
    amount_minor: 299,
    status: 'succeeded',
    created_at: '2025-01-15T10:02:00Z',
    ...overrides,
  }
}

/** Build a recorded refund. */
export function makeRefund(overrides: Partial<Refund> = {}): Refund {
  return {
    public_id: 'ref_01',
    order_id: makeAdminOrder().public_id,
    amount_minor: 299,
    currency: 'USD',
    reason: 'Duplicate charge reported by the student',
    status: 'succeeded',
    created_at: '2025-01-15T12:00:00Z',
    ...overrides,
  }
}

/** Build an order detail with its money trail. */
export function makeAdminOrderDetail(overrides: Partial<AdminOrderDetail> = {}): AdminOrderDetail {
  return {
    ...makeAdminOrder(),
    payments: [makeAdminPayment()],
    refunds: [makeRefund()],
    ...overrides,
  }
}

/** Build a user detail with linked accounts, subscription, and orders. */
export function makeAdminUserDetail(overrides: Partial<AdminUserDetail> = {}): AdminUserDetail {
  const user = makeAdminUser()

  return {
    ...user,
    telegram_accounts: [
      {
        telegram_id: user.telegram_id ?? 0,
        username: user.telegram_username,
        first_name: user.first_name,
        last_name: user.last_name,
        is_primary: true,
      },
    ],
    subscription: makeAdminSubscription(),
    orders: [makeAdminOrder()],
    ...overrides,
  }
}

/** Build one document row inside an ingestion run. */
export function makeIngestionRunItem(overrides: Partial<IngestionRunItem> = {}): IngestionRunItem {
  return {
    public_id: 'irn_item_01',
    run_id: 'irn_01',
    external_ref: 'textbook/grade12/math/chapter1.pdf',
    content_hash: 'sha256:5f2b9c',
    status: 'succeeded',
    error: null,
    ...overrides,
  }
}

/** Build an ingestion run (defaults to a partial run). */
export function makeIngestionRun(overrides: Partial<IngestionRun> = {}): IngestionRun {
  return {
    public_id: 'irn_01',
    source: 'textbook-import',
    status: 'partial',
    items_total: 10,
    items_succeeded: 9,
    items_failed: 1,
    started_at: '2025-01-14T01:00:00Z',
    finished_at: '2025-01-14T01:12:00Z',
    ...overrides,
  }
}

/** Build an ingestion run detail with its items. */
export function makeIngestionRunDetail(
  overrides: Partial<IngestionRunDetail> = {},
): IngestionRunDetail {
  return {
    ...makeIngestionRun(),
    items: [
      makeIngestionRunItem(),
      makeIngestionRunItem({
        public_id: 'irn_item_02',
        external_ref: 'textbook/grade12/math/chapter2.pdf',
        content_hash: 'sha256:aa10e4',
        status: 'failed',
        error: 'Unreadable scanned page 4',
      }),
    ],
    ...overrides,
  }
}

/** Build a scheduled channel post. */
export function makeChannelPost(overrides: Partial<ChannelPost> = {}): ChannelPost {
  return {
    public_id: 'chp_post_01',
    body: 'សួស្តីសិស្សទាំងអស់! មេរៀនថ្មីអំពីសមីការដឺក្រេទីពីរ បានចេញផ្សាយហើយ។',
    status: 'scheduled',
    scheduled_at: '2025-01-16T08:00:00Z',
    dispatched_at: null,
    created_at: '2025-01-15T08:00:00Z',
    ...overrides,
  }
}

/** Build one LLM request log row. */
export function makeLlmRequestLog(overrides: Partial<LlmRequestLog> = {}): LlmRequestLog {
  return {
    public_id: 'llm_01',
    model: 'gpt-4.1-mini',
    prompt_version: 'tutor_answer.v3.km',
    tokens_in: 1200,
    tokens_out: 320,
    cost_minor: 12,
    currency: 'USD',
    latency_ms: 2400,
    status: 'succeeded',
    created_at: '2025-01-15T10:05:00Z',
    ...overrides,
  }
}

/** Build a student feedback row. */
export function makeFeedbackRow(overrides: Partial<FeedbackRow> = {}): FeedbackRow {
  return {
    public_id: 'fb_01',
    message_id: makeTutorAnswer().message_id,
    user_id: makeAdminUser().public_id,
    user_name: 'Dara Sok',
    rating: 1,
    comment: 'ពន្យល់បានច្បាស់ណាស់',
    created_at: '2025-01-15T10:06:00Z',
    ...overrides,
  }
}

/** Build an audit log row for a money-moving action. */
export function makeAuditLog(overrides: Partial<AuditLog> = {}): AuditLog {
  return {
    public_id: 'aud_01',
    actor_id: 'usr_staff_01',
    actor_name: 'Staff Member',
    action: 'order.refund',
    subject_type: 'order',
    subject_id: makeAdminOrder().public_id,
    reason: 'Duplicate charge',
    metadata: { amount_minor: 299 },
    created_at: '2025-01-15T12:05:00Z',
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
  grade,
  makeGrade({
    public_id: 'grd_011',
    code: 'grade_11',
    name_km: 'ថ្នាក់ទី ១១',
    name_en: 'Grade 11',
    sort_order: 11,
  }),
  makeGrade({
    public_id: 'grd_010',
    code: 'grade_10',
    name_km: 'ថ្នាក់ទី ១០',
    name_en: 'Grade 10',
    sort_order: 10,
  }),
]

export const subject: Subject = makeSubject()

export const subjects: Subject[] = [
  subject,
  makeSubject({
    public_id: 'sub_physics',
    code: 'physics',
    name_km: 'រូបវិទ្យា',
    name_en: 'Physics',
    icon: 'atom',
    sort_order: 2,
  }),
  makeSubject({
    public_id: 'sub_khmer',
    code: 'khmer',
    name_km: 'អក្សរសាស្ត្រខ្មែរ',
    name_en: 'Khmer Literature',
    icon: 'book',
    sort_order: 3,
  }),
]

export const chapter: Chapter = makeChapter()

export const chapters: Chapter[] = [
  chapter,
  makeChapter({
    public_id: 'chp_functions',
    title_km: 'អនុគមន៍',
    title_en: 'Functions',
    sort_order: 2,
    lesson_count: 2,
  }),
]

export const lesson: Lesson = makeLesson()

export const lessons: Lesson[] = [
  lesson,
  makeLesson({
    public_id: 'lsn_quadratic_02',
    title_km: 'រូបមន្តសមីការដឺក្រេទីពីរ',
    title_en: 'The quadratic formula',
    estimated_minutes: 15,
    sort_order: 2,
    published_at: '2025-01-11T08:00:00Z',
  }),
  makeLesson({
    public_id: 'lsn_functions_01',
    chapter_id: 'chp_functions',
    title_km: 'អនុគមន៍ និងក្រាហ្វ',
    title_en: 'Functions and graphs',
    status: 'draft',
    estimated_minutes: 10,
    published_at: null,
  }),
]

export const lessonSections: LessonSection[] = [
  makeLessonSection(),
  makeLessonSection({
    public_id: 'sec_02',
    kind: 'example',
    title_km: 'ឧទាហរណ៍',
    title_en: 'Example',
    body_md: 'ដោះស្រាយ $x^2 - 5x + 6 = 0$។ ចម្លើយគឺ $x = 2$ ឬ $x = 3$។',
    sort_order: 2,
  }),
  makeLessonSection({
    public_id: 'sec_03',
    kind: 'exercise',
    title_km: 'លំហាត់',
    title_en: 'Exercise',
    body_md: 'ដោះស្រាយ $x^2 - 7x + 12 = 0$។',
    sort_order: 3,
  }),
  makeLessonSection({
    public_id: 'sec_04',
    kind: 'summary',
    title_km: 'សេចក្តីសង្ខេប',
    title_en: 'Summary',
    body_md: 'រូបមន្ត៖ $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$។',
    sort_order: 4,
  }),
]

export const lessonDetail: LessonDetail = makeLessonDetail({ sections: lessonSections })

export const planPrices: PlanPrice[] = [
  makePlanPrice(),
  makePlanPrice({ public_id: 'prc_premium_khr', currency: 'KHR', amount_minor: 1200000 }),
]

export const entitlements: EntitlementMap = makeEntitlements()

export const plan: Plan = makePlan()

export const plans: Plan[] = [
  plan,
  makePlan({
    public_id: 'pln_free',
    code: 'free',
    name_km: 'កញ្ចប់ឥតគិតថ្លៃ',
    name_en: 'Free plan',
    description_km: 'មេរៀនមួយចំនួន និងសំណួរ ៥ ក្នុងមួយថ្ងៃ។',
    description_en: 'Selected lessons and 5 questions per day.',
    days: 0,
    prices: [],
    entitlements: { 'tutor.questions_per_day': 5, 'lessons.full_access': false },
  }),
]

export const user: User = makeUser()

export const subscription: Subscription = makeSubscription()

export const usage: UsageSummary = makeUsage()

export const me: MeResponse = makeMe()

export const order: Order = makeOrder()

export const tutorSource: TutorSource = makeTutorSource()

export const tutorAnswer: TutorAnswer = makeTutorAnswer()

export const adminUser: AdminUser = makeAdminUser()

export const adminUsers: AdminUser[] = [
  adminUser,
  makeAdminUser({
    public_id: 'usr_admin_view_2',
    telegram_id: 555000111,
    telegram_username: null,
    first_name: 'Chantha',
    last_name: null,
    language: 'en',
    status: 'blocked',
    grade_id: null,
    created_at: '2024-10-01T09:00:00Z',
    updated_at: '2025-01-10T09:00:00Z',
    last_seen_at: null,
  }),
]

export const adminSubscription: AdminSubscription = makeAdminSubscription()

export const adminOrder: AdminOrder = makeAdminOrder()

export const adminPayment: AdminPayment = makeAdminPayment()

export const refund: Refund = makeRefund()

export const adminOrderDetail: AdminOrderDetail = makeAdminOrderDetail()

export const adminUserDetail: AdminUserDetail = makeAdminUserDetail()

export const ingestionRunItem: IngestionRunItem = makeIngestionRunItem()

export const ingestionRun: IngestionRun = makeIngestionRun()

export const ingestionRunDetail: IngestionRunDetail = makeIngestionRunDetail()

export const channelPost: ChannelPost = makeChannelPost()

export const llmRequestLog: LlmRequestLog = makeLlmRequestLog()

export const feedbackRow: FeedbackRow = makeFeedbackRow()

export const auditLog: AuditLog = makeAuditLog()

export const auditLogs: AuditLog[] = [auditLog]
