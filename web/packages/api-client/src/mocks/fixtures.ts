/**
 * Deterministic fixtures for mocks and tests.
 *
 * Shapes are typed from `../types`, so a field rename in the wire types breaks
 * the fixtures at compile time and MSW handlers cannot drift from the contract
 * (FRONTEND_ARCHITECTURE.md §14).
 */

import type {
  AdminOrder,
  AdminOrderDetail,
  AdminPayment,
  AdminSubscription,
  AdminUser,
  AdminUserDetail,
  ApiMeta,
  Chapter,
  ChannelPost,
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
} from '../types'

/** Pagination metadata used by every list fixture. */
export const meta: ApiMeta = { page: 1, per_page: 20, total: 3, total_pages: 1 }

export const grade: Grade = {
  public_id: 'grd_012',
  code: 'grade_12',
  name_km: 'ថ្នាក់ទី ១២',
  name_en: 'Grade 12',
  sort_order: 12,
}

export const grades: Grade[] = [
  grade,
  {
    public_id: 'grd_011',
    code: 'grade_11',
    name_km: 'ថ្នាក់ទី ១១',
    name_en: 'Grade 11',
    sort_order: 11,
  },
  {
    public_id: 'grd_010',
    code: 'grade_10',
    name_km: 'ថ្នាក់ទី ១០',
    name_en: 'Grade 10',
    sort_order: 10,
  },
]

export const subject: Subject = {
  public_id: 'sub_math',
  grade_id: grade.public_id,
  code: 'mathematics',
  name_km: 'គណិតវិទ្យា',
  name_en: 'Mathematics',
  icon: 'calculator',
  sort_order: 1,
}

export const subjects: Subject[] = [
  subject,
  {
    public_id: 'sub_physics',
    grade_id: grade.public_id,
    code: 'physics',
    name_km: 'រូបវិទ្យា',
    name_en: 'Physics',
    icon: 'atom',
    sort_order: 2,
  },
  {
    public_id: 'sub_khmer',
    grade_id: grade.public_id,
    code: 'khmer',
    name_km: 'អក្សរសាស្ត្រខ្មែរ',
    name_en: 'Khmer Literature',
    icon: 'book',
    sort_order: 3,
  },
]

export const chapter: Chapter = {
  public_id: 'chp_quadratic',
  subject_id: subject.public_id,
  title_km: 'សមីការដឺក្រេទីពីរ',
  title_en: 'Quadratic equations',
  sort_order: 1,
  lesson_count: 3,
}

export const chapters: Chapter[] = [
  chapter,
  {
    public_id: 'chp_functions',
    subject_id: subject.public_id,
    title_km: 'អនុគមន៍',
    title_en: 'Functions',
    sort_order: 2,
    lesson_count: 2,
  },
]

export const lesson: Lesson = {
  public_id: 'lsn_quadratic_01',
  chapter_id: chapter.public_id,
  subject_id: subject.public_id,
  grade_id: grade.public_id,
  title_km: 'សេចក្តីផ្តើមសមីការដឺក្រេទីពីរ',
  title_en: 'Introduction to quadratic equations',
  status: 'published',
  estimated_minutes: 12,
  sort_order: 1,
  published_at: '2025-01-10T08:00:00Z',
}

export const lessons: Lesson[] = [
  lesson,
  {
    public_id: 'lsn_quadratic_02',
    chapter_id: chapter.public_id,
    subject_id: subject.public_id,
    grade_id: grade.public_id,
    title_km: 'រូបមន្តសមីការដឺក្រេទីពីរ',
    title_en: 'The quadratic formula',
    status: 'published',
    estimated_minutes: 15,
    sort_order: 2,
    published_at: '2025-01-11T08:00:00Z',
  },
  {
    public_id: 'lsn_functions_01',
    chapter_id: 'chp_functions',
    subject_id: subject.public_id,
    grade_id: grade.public_id,
    title_km: 'អនុគមន៍ និងក្រាហ្វ',
    title_en: 'Functions and graphs',
    status: 'draft',
    estimated_minutes: 10,
    sort_order: 1,
    published_at: null,
  },
]

export const lessonSections: LessonSection[] = [
  {
    public_id: 'sec_01',
    kind: 'text',
    title_km: 'និយមន័យ',
    title_en: 'Definition',
    body_md: 'សមីការដឺក្រេទីពីរ មានទម្រង់ $ax^2 + bx + c = 0$ ដែល $a \\neq 0$។',
    sort_order: 1,
  },
  {
    public_id: 'sec_02',
    kind: 'example',
    title_km: 'ឧទាហរណ៍',
    title_en: 'Example',
    body_md: 'ដោះស្រាយ $x^2 - 5x + 6 = 0$។ ចម្លើយគឺ $x = 2$ ឬ $x = 3$។',
    sort_order: 2,
  },
  {
    public_id: 'sec_03',
    kind: 'exercise',
    title_km: 'លំហាត់',
    title_en: 'Exercise',
    body_md: 'ដោះស្រាយ $x^2 - 7x + 12 = 0$។',
    sort_order: 3,
  },
  {
    public_id: 'sec_04',
    kind: 'summary',
    title_km: 'សេចក្តីសង្ខេប',
    title_en: 'Summary',
    body_md: 'រូបមន្តសមីការដឺក្រេទីពីរ៖ $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$។',
    sort_order: 4,
  },
]

export const lessonDetail: LessonDetail = {
  ...lesson,
  sections: lessonSections,
  progress: { completed: false, scroll_position: 0.25 },
}

export const planPrices: PlanPrice[] = [
  {
    public_id: 'prc_premium_usd',
    plan_id: 'pln_premium',
    currency: 'USD',
    amount_minor: 299,
    is_active: true,
  },
  {
    public_id: 'prc_premium_khr',
    plan_id: 'pln_premium',
    currency: 'KHR',
    amount_minor: 1200000,
    is_active: true,
  },
]

export const entitlements: EntitlementMap = {
  'tutor.questions_per_day': 50,
  'lessons.full_access': true,
  'lessons.offline': true,
  'tutor.sources': true,
}

export const plan: Plan = {
  public_id: 'pln_premium',
  code: 'premium_monthly',
  name_km: 'កញ្ចប់សមាជិកប្រចាំខែ',
  name_en: 'Monthly membership',
  description_km: 'មេរៀនពេញលេញ និងសំណួរគ្រូ AI ៥០ ក្នុងមួយថ្ងៃ។',
  description_en: 'Full lessons and 50 AI tutor questions per day.',
  days: 30,
  is_active: true,
  prices: planPrices,
  entitlements,
}

export const plans: Plan[] = [
  plan,
  {
    public_id: 'pln_free',
    code: 'free',
    name_km: 'កញ្ចប់ឥតគិតថ្លៃ',
    name_en: 'Free plan',
    description_km: 'មេរៀនមួយចំនួន និងសំណួរ ៥ ក្នុងមួយថ្ងៃ។',
    description_en: 'Selected lessons and 5 questions per day.',
    days: 0,
    is_active: true,
    prices: [],
    entitlements: { 'tutor.questions_per_day': 5, 'lessons.full_access': false },
  },
]

export const user: User = {
  public_id: 'usr_sophea',
  telegram_id: 123456789,
  telegram_username: 'sophea_study',
  first_name: 'Sophea',
  last_name: 'Chan',
  language: 'km',
  role: 'student',
  grade_id: grade.public_id,
  created_at: '2024-11-01T09:00:00Z',
}

export const subscription: Subscription = {
  public_id: 'sub_active_01',
  user_id: user.public_id,
  plan_id: plan.public_id,
  plan_code: plan.code,
  status: 'active',
  started_at: '2025-01-01T00:00:00Z',
  current_period_end: '2025-02-01T00:00:00Z',
  cancel_at_period_end: false,
}

export const usage: UsageSummary = {
  period_start: '2025-01-15T00:00:00+07:00',
  period_end: '2025-01-16T00:00:00+07:00',
  tutor_questions_used: 7,
  tutor_questions_limit: 50,
  lessons_read: 3,
  lessons_read_limit: 100,
}

export const me: MeResponse = {
  user,
  entitlements,
  subscription,
  usage,
}

export const order: Order = {
  public_id: 'ord_pending_01',
  plan_id: plan.public_id,
  currency: 'USD',
  amount_minor: 299,
  status: 'pending',
  payment_url: 'https://pay.example.com/session/ord_pending_01',
  qr_string: '00020101021229370016ABA0000000010203',
  expires_at: '2025-01-15T11:00:00Z',
  created_at: '2025-01-15T10:00:00Z',
  paid_at: null,
}

export const tutorSource: TutorSource = {
  lesson_id: lesson.public_id,
  lesson_title_km: lesson.title_km,
  lesson_title_en: lesson.title_en,
  section_id: lessonSections[0]?.public_id ?? null,
  score: 0.92,
}

export const tutorAnswer: TutorAnswer = {
  message_id: 'msg_01',
  answer_md:
    'សមីការដឺក្រេទីពីរ គឺជាសមីការដែលមានទម្រង់ $ax^2 + bx + c = 0$ ដែល $a \\neq 0$។\n\nឧទាហរណ៍ $x^2 - 5x + 6 = 0$ មានចម្លើយ $x = 2$ និង $x = 3$។',
  sources: [tutorSource],
  answered_at: '2025-01-15T10:05:00Z',
}

// ---------------------------------------------------------------------------
// Admin fixtures
// ---------------------------------------------------------------------------

export const adminUser: AdminUser = {
  public_id: 'usr_admin_view',
  telegram_id: 987654321,
  telegram_username: 'dara_grade12',
  first_name: 'Dara',
  last_name: 'Sok',
  language: 'km',
  role: 'student',
  status: 'active',
  grade_id: grade.public_id,
  created_at: '2024-12-01T09:00:00Z',
  updated_at: '2025-01-14T09:00:00Z',
  last_seen_at: '2025-01-15T09:30:00Z',
}

export const adminUsers: AdminUser[] = [
  adminUser,
  {
    public_id: 'usr_admin_view_2',
    telegram_id: 555000111,
    telegram_username: null,
    first_name: 'Chantha',
    last_name: null,
    language: 'en',
    role: 'student',
    status: 'blocked',
    grade_id: null,
    created_at: '2024-10-01T09:00:00Z',
    updated_at: '2025-01-10T09:00:00Z',
    last_seen_at: null,
  },
]

export const adminSubscription: AdminSubscription = {
  public_id: subscription.public_id,
  user_id: adminUser.public_id,
  user_name: `${adminUser.first_name} ${adminUser.last_name ?? ''}`.trim(),
  plan_id: plan.public_id,
  plan_code: plan.code,
  status: 'active',
  started_at: subscription.started_at,
  current_period_end: subscription.current_period_end,
  cancel_at_period_end: false,
  created_at: subscription.started_at,
}

export const adminOrder: AdminOrder = {
  public_id: order.public_id,
  user_id: adminUser.public_id,
  user_name: `${adminUser.first_name} ${adminUser.last_name ?? ''}`.trim(),
  plan_id: plan.public_id,
  plan_code: plan.code,
  currency: 'USD',
  amount_minor: 299,
  status: 'paid',
  created_at: order.created_at,
  paid_at: '2025-01-15T10:02:00Z',
}

export const adminPayment: AdminPayment = {
  public_id: 'pay_01',
  order_id: adminOrder.public_id,
  provider: 'aba',
  provider_ref: 'ABA-2025-000123',
  currency: 'USD',
  amount_minor: 299,
  status: 'succeeded',
  created_at: '2025-01-15T10:02:00Z',
}

export const refund: Refund = {
  public_id: 'ref_01',
  order_id: adminOrder.public_id,
  amount_minor: 299,
  currency: 'USD',
  reason: 'Duplicate charge reported by the student',
  status: 'succeeded',
  created_at: '2025-01-15T12:00:00Z',
}

export const adminOrderDetail: AdminOrderDetail = {
  ...adminOrder,
  payments: [adminPayment],
  refunds: [refund],
}

export const adminUserDetail: AdminUserDetail = {
  ...adminUser,
  telegram_accounts: [
    {
      telegram_id: adminUser.telegram_id ?? 0,
      username: adminUser.telegram_username,
      first_name: adminUser.first_name,
      last_name: adminUser.last_name,
      is_primary: true,
    },
  ],
  subscription: adminSubscription,
  orders: [adminOrder],
}

export const ingestionRunItem: IngestionRunItem = {
  public_id: 'irn_item_01',
  run_id: 'irn_01',
  external_ref: 'textbook/grade12/math/chapter1.pdf',
  content_hash: 'sha256:5f2b9c',
  status: 'succeeded',
  error: null,
}

export const ingestionRun: IngestionRun = {
  public_id: 'irn_01',
  source: 'textbook-import',
  status: 'partial',
  items_total: 10,
  items_succeeded: 9,
  items_failed: 1,
  started_at: '2025-01-14T01:00:00Z',
  finished_at: '2025-01-14T01:12:00Z',
}

export const ingestionRunDetail: IngestionRunDetail = {
  ...ingestionRun,
  items: [
    ingestionRunItem,
    {
      public_id: 'irn_item_02',
      run_id: ingestionRun.public_id,
      external_ref: 'textbook/grade12/math/chapter2.pdf',
      content_hash: 'sha256:aa10e4',
      status: 'failed',
      error: 'Unreadable scanned page 4',
    },
  ],
}

export const channelPost: ChannelPost = {
  public_id: 'chp_post_01',
  body: 'សួស្តីសិស្សទាំងអស់! មេរៀនថ្មីអំពីសមីការដឺក្រេទីពីរ បានចេញផ្សាយហើយ។',
  status: 'scheduled',
  scheduled_at: '2025-01-16T08:00:00Z',
  dispatched_at: null,
  created_at: '2025-01-15T08:00:00Z',
}

export const llmRequestLog: LlmRequestLog = {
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
}

export const feedbackRow: FeedbackRow = {
  public_id: 'fb_01',
  message_id: tutorAnswer.message_id,
  user_id: adminUser.public_id,
  user_name: `${adminUser.first_name} ${adminUser.last_name ?? ''}`.trim(),
  rating: 1,
  comment: 'ពន្យល់បានច្បាស់ណាស់',
  created_at: '2025-01-15T10:06:00Z',
}
