import 'server-only'

import type { Order } from '@scholarbot/api-client'

import { NO_STORE, getServerApiClient } from '@/lib/api-server'

/**
 * Server-side order read for the checkout screen.
 *
 * `no-store` is mandatory: order state changes asynchronously as the gateway
 * webhook lands, and a cached order could show "pending" after payment.
 */
export async function getOrder(orderId: string): Promise<Order | null> {
  const api = getServerApiClient(NO_STORE)

  try {
    return await api.orders.get(orderId)
  } catch {
    return null
  }
}
