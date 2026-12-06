'use server'

import { getUserApiClient } from '@/server/api'
import { isAuthenticated } from '@/server/session'
import { errorMessageKey } from '@/shared/lib/errors'

import { toOrderSnapshot, type OrderSnapshot } from '../types'

export type StartCheckoutResult =
  | { readonly ok: true; readonly order: OrderSnapshot }
  | { readonly ok: false; readonly errorKey: string }

/** Creates a KHQR order for one plan price and returns its QR payload. */
export async function startCheckoutAction(planPriceId: string): Promise<StartCheckoutResult> {
  if (!/^\d{1,18}$/.test(planPriceId)) {
    return { ok: false, errorKey: 'errors.codes.validationError' }
  }
  if (!(await isAuthenticated())) {
    return { ok: false, errorKey: 'errors.codes.unauthorized' }
  }
  try {
    const checkout = await getUserApiClient().orders.create({ plan_price_id: Number(planPriceId) })
    return { ok: true, order: toOrderSnapshot(checkout) }
  } catch (error) {
    return { ok: false, errorKey: errorMessageKey(error) }
  }
}
