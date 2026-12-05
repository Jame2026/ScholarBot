'use server'

import { getUserApiClient } from '@/server/api'
import { isAuthenticated } from '@/server/session'
import { errorMessageKey } from '@/shared/lib/errors'

import { orderIdSchema } from '../schemas/order-status-schema'
import { toOrderSnapshot, type OrderSnapshot } from '../types'

export type OrderStatusResult =
  | { readonly ok: true; readonly order: OrderSnapshot }
  | { readonly ok: false; readonly errorKey: string }

/**
 * Reads one order's status for the checkout poller.
 *
 * Checkout polling is the one client-side read in the app, and it must carry the
 * httpOnly session, so it goes through this Server Action instead of a public
 * Route Handler. Success is derived exclusively from this payload: the return
 * URL of the gateway is never consulted.
 */
export async function getOrderStatusAction(orderId: unknown): Promise<OrderStatusResult> {
  const parsed = orderIdSchema.safeParse(orderId)
  if (!parsed.success) {
    return { ok: false, errorKey: 'errors.validation' }
  }

  if (!(await isAuthenticated())) {
    return { ok: false, errorKey: 'errors.unauthorized' }
  }

  try {
    const api = getUserApiClient()
    const order = await api.orders.get(parsed.data)

    return { ok: true, order: toOrderSnapshot(order) }
  } catch (error) {
    return { ok: false, errorKey: errorMessageKey(error) }
  }
}
