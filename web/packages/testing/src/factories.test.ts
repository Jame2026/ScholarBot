import { describe, expect, it } from 'vitest'

import {
  adminListParams,
  makeAdminOrder,
  makeAdminOrderDetail,
  makeGrade,
  makeLesson,
  makeLessonDetail,
  makeMe,
  makeOrder,
  makePlan,
  makePlanPrice,
  makeSubscription,
  makeUser,
  meta,
} from './factories'

describe('factory defaults', () => {
  it('builds a grade with stable, Khmer-first defaults', () => {
    const grade = makeGrade()

    expect(grade.public_id).toBe('grd_012')
    expect(grade.name_km).toBe('ថ្នាក់ទី ១២')
    expect(grade.sort_order).toBe(12)
  })

  it('builds a lesson linked to the default chapter/subject/grade', () => {
    const lesson = makeLesson()

    expect(lesson.status).toBe('published')
    expect(lesson.chapter_id).toBe('chp_quadratic')
    expect(lesson.published_at).not.toBeNull()
  })

  it('builds a plan whose prices point at the plan', () => {
    const plan = makePlan()

    expect(plan.prices.length).toBeGreaterThan(0)
    expect(plan.prices[0]?.plan_id).toBe(plan.public_id)
    expect(plan.entitlements['tutor.questions_per_day']).toBe(50)
  })

  it('builds a pending order that has not been paid', () => {
    const order = makeOrder()

    expect(order.status).toBe('pending')
    expect(order.paid_at).toBeNull()
    expect(order.amount_minor).toBe(299)
  })

  it('builds a me response with identity, entitlements, subscription, and quota', () => {
    const me = makeMe()

    expect(me.user.public_id).toBe(makeUser().public_id)
    expect(me.subscription?.status).toBe('active')
    expect(me.usage.tutor_questions_limit).toBe(50)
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
    const lesson = makeLesson({ title_en: 'Overridden title' })

    expect(lesson.title_en).toBe('Overridden title')
    expect(lesson.public_id).toBe('lsn_quadratic_01')
  })

  it('overrides nested collections wholesale', () => {
    const detail = makeLessonDetail({ sections: [], progress: null })

    expect(detail.sections).toEqual([])
    expect(detail.progress).toBeNull()
  })

  it('lets a plan price change currency and amount', () => {
    const price = makePlanPrice({ currency: 'KHR', amount_minor: 1200000 })

    expect(price.currency).toBe('KHR')
    expect(price.amount_minor).toBe(1200000)
  })

  it('lets a subscription drop to cancelled', () => {
    const subscription = makeSubscription({ status: 'cancelled', cancel_at_period_end: true })

    expect(subscription.status).toBe('cancelled')
    expect(subscription.cancel_at_period_end).toBe(true)
  })
})

describe('factory isolation', () => {
  it('returns a fresh object each call', () => {
    const first = makeUser()
    const second = makeUser({ first_name: 'Chantha' })

    expect(second).not.toBe(first)
    expect(first.first_name).toBe('Sophea')
  })

  it('does not share nested arrays and objects between calls', () => {
    const first = makePlan()
    const second = makePlan()

    first.prices.pop()
    first.entitlements['tutor.questions_per_day'] = 0

    expect(second.prices).toHaveLength(1)
    expect(second.entitlements['tutor.questions_per_day']).toBe(50)
  })
})
