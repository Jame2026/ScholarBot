import type { PlanPrice } from '@scholarbot/api-client'

/** Currency shown first when a plan has several prices. */
export const PREFERRED_CURRENCY: PlanPrice['currency'] = 'USD'

/**
 * Picks the price to display for a plan.
 *
 * Pricing lives in the backend (`plan_prices`), so this only chooses which of the
 * returned prices to surface; it never derives an amount.
 */
export function selectDisplayPrice(prices: readonly PlanPrice[]): PlanPrice | null {
  const active = prices.filter((price) => price.is_active)

  if (active.length === 0) {
    return null
  }

  const preferred = active.find((price) => price.currency === PREFERRED_CURRENCY)
  return preferred ?? active[0] ?? null
}

/** Number of days in a plan, as a whole number. */
export function planDaysLabel(days: number): number {
  return Math.max(0, Math.trunc(days))
}
