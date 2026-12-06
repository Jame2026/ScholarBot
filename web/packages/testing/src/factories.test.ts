import { describe, expect, it } from 'vitest'

import {
  adminListParams,
  makeAdminOrder,
  makeAdminOrderDetail,
  makeCheckout,
  makeGrade,
  makeLesson,
  makeLessonDetail,
  makeMe,
  makeOrder,
  makePlan,
  makePlanPrice,
  makeProgressSummary,
  makeSubscription,
  makeUser,
  meta,
} from './factories'

describe('factory defaults', () => {
  it('builds a grade with stable, Khmer-first defaults', () => {
    const grade = makeGrade()

    expect(grade.id).toBe('4')
    expect(grade.name_km).toBe('ថ្នាក់ទី១០')
  })

  it('builds a published lesson linked to the default chapter', () => {
    const lesson = makeLesson()

    expect(lesson.status).toBe('published')
    expect(lesson.chapter_id).toBe('7')
  })

  it('builds a plan priced in minor units with resolved entitlements', () => {
    const plan = makePlan()

    expect(plan.prices[0]?.amount_minor).toBe(500)
    expect(plan.prices[0]?.interval).toBe('month')
    expect(plan.entitlements.limits.ai_questions_per_day).toBe(30)
  })

  it('builds a KHQR checkout awaiting payment', () => {
    const checkout = makeCheckout()
    const order = makeOrder()

    expect(checkout.qr_payload).toBeTruthy()
    expect(order.status).toBe('awaiting_payment')
    expect(order.paid_at).toBeUndefined()
  })

  it('builds a me response that is the profile', () => {
    expect(makeMe().public_id).toBe(makeUser().public_id)
  })

  it('builds a progress summary with a lesson to continue', () => {
    const summary = makeProgressSummary()

    expect(summary.percent).toBe(75)
    expect(summary.continue?.lesson_id).toBe(makeLesson().id)
  })

  it('builds an order detail with the full money trail', () => {
    const detail = makeAdminOrderDetail()

    expect(detail.payments).toHaveLength(1)
    expect(detail.refunds).toHaveLength(1)
    expect(detail.order_public_id).toBe(makeAdminOrder().order_public_id)
  })

  it('exposes pagination metadata for list handlers', () => {
    expect(meta.page).toBe(1)
    expect(meta.per_page).toBe(20)
    expect(adminListParams.page).toBe(1)
  })
})

describe('overrides', () => {
  it('overrides a scalar field without touching the rest', () => {
    const lesson = makeLesson({ title_km: 'ចំណងជើងថ្មី' })

    expect(lesson.title_km).toBe('ចំណងជើងថ្មី')
    expect(lesson.id).toBe('42')
  })

  it('overrides nested collections wholesale', () => {
    expect(makeLessonDetail({ sections: [] }).sections).toEqual([])
  })

  it('lets a plan price change currency and amount', () => {
    const price = makePlanPrice({ currency: 'KHR', amount_minor: 20000 })

    expect(price.currency).toBe('KHR')
    expect(price.amount_minor).toBe(20000)
  })

  it('lets a subscription be canceled at period end', () => {
    const subscription = makeSubscription({ status: 'canceled', cancel_at_period_end: true })

    expect(subscription.status).toBe('canceled')
    expect(subscription.cancel_at_period_end).toBe(true)
  })
})

describe('factory isolation', () => {
  it('returns a fresh object each call', () => {
    const first = makeUser()
    const second = makeUser({ display_name: 'Chantha' })

    expect(second).not.toBe(first)
    expect(first.display_name).toBe('សុខា')
  })

  it('does not share nested arrays and objects between calls', () => {
    const first = makePlan()
    const second = makePlan()

    first.prices.pop()
    first.entitlements.limits.ai_questions_per_day = 0

    expect(second.prices).toHaveLength(1)
    expect(second.entitlements.limits.ai_questions_per_day).toBe(30)
  })
})
