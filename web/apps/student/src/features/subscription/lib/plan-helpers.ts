import type { Plan, PlanPrice } from '@scholarbot/api-client'

const INTERVAL_ORDER: Readonly<Record<PlanPrice['interval'], number>> = {
  month: 1,
  quarter: 2,
  year: 3,
}

const CYCLE_KEYS: Readonly<Record<PlanPrice['interval'], string>> = {
  month: 'billingCycle.monthly',
  quarter: 'billingCycle.quarterly',
  year: 'billingCycle.yearly',
}

/** Prices a student can pay for, shortest billing period first. */
export function paidPrices(plan: Plan): PlanPrice[] {
  return plan.prices
    .filter((price) => price.amount_minor > 0)
    .sort((a, b) => INTERVAL_ORDER[a.interval] - INTERVAL_ORDER[b.interval])
}

/** The cheapest paid price to headline a plan; null for a free plan. */
export function selectDisplayPrice(prices: readonly PlanPrice[]): PlanPrice | null {
  const paid = prices.filter((price) => price.amount_minor > 0)
  return paid.reduce<PlanPrice | null>(
    (best, price) => (best === null || price.amount_minor < best.amount_minor ? price : best),
    null,
  )
}

/** `checkout.*` copy key for a billing period. */
export function billingCycleKey(price: PlanPrice): string {
  return CYCLE_KEYS[price.interval]
}

/** The plan's daily AI question limit, when it sets one. */
export function dailyQuestions(plan: Plan): number | null {
  const limit = plan.entitlements.limits.ai_questions_per_day
  return typeof limit === 'number' ? limit : null
}
