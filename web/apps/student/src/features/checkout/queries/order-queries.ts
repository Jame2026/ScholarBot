import 'server-only'

import type { Order } from '@scholarbot/api-client'

import { getUserApiClient } from '@/server/api'

/**
 * Server-side order read for the checkout screen.
 *
 * `no-store` is mandatory: order state changes asynchronously as the gateway
 * webhook lands, and a cached order could show "pending" after payment.
 */
export async function getOrder(orderId: string): Promise<Order | null> {
  const api = getUserApiClient()

  try {
    return await api.orders.get(orderId)
  } catch {
    return null
  }
}
