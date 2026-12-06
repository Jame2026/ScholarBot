import { describe, expect, it } from 'vitest'

import type { Plan, PlanPrice } from '@scholarbot/api-client'

import { billingCycleKey, dailyQuestions, paidPrices, selectDisplayPrice } from './plan-helpers'

const price = (id: string, amount: number, interval: PlanPrice['interval']): PlanPrice => ({
  id,
  currency: 'USD',
  amount_minor: amount,
  interval,
  interval_count: 1,
})

const plan = (prices: PlanPrice[], limit?: number): Plan => ({
  id: '2',
  code: 'pro',
  name_km: 'ប្រូ',
  name_en: 'Pro',
  tier: 'pro',
  prices,
  entitlements: {
    limits: limit === undefined ? {} : { ai_questions_per_day: limit },
    flags: {},
    status: 'plan_default',
  },
})

describe('plan helpers', () => {
  it('lists only paid prices, shortest billing period first', () => {
    const prices = [price('3', 800, 'quarter'), price('1', 0, 'month'), price('2', 300, 'month')]

    expect(paidPrices(plan(prices)).map((p) => p.id)).toEqual(['2', '3'])
  })

  it('displays the cheapest paid price, or none for a free plan', () => {
    expect(selectDisplayPrice([price('3', 800, 'quarter'), price('2', 300, 'month')])?.id).toBe('2')
    expect(selectDisplayPrice([price('1', 0, 'month')])).toBeNull()
  })

  it('maps billing intervals to checkout copy keys', () => {
    expect(billingCycleKey(price('2', 300, 'month'))).toBe('billingCycle.monthly')
    expect(billingCycleKey(price('3', 800, 'quarter'))).toBe('billingCycle.quarterly')
    expect(billingCycleKey(price('4', 3000, 'year'))).toBe('billingCycle.yearly')
  })

  it('reads the daily AI question limit when the plan sets one', () => {
    expect(dailyQuestions(plan([], 20))).toBe(20)
    expect(dailyQuestions(plan([]))).toBeNull()
  })
})
