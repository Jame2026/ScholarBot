/**
 * Checkout order hooks.
 *
 * Success is **only** what the backend reports (FRONTEND_ARCHITECTURE.md §9.3):
 * the checkout screen polls `GET /orders/{id}` while the status is `pending` and
 * stops polling on `paid`/`failed`/`expired`/`refunded`. A return URL or redirect
 * never marks an order paid.
 */

'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Id } from '../core/wire'
import type { Checkout, CreateOrderInput, OrderStatus } from '../endpoints/orders'
import { queryKeys } from '../query-keys'
import { useApiClient } from './api-client-provider'

/** How often the checkout screen re-reads an unpaid order. */
export const ORDER_POLL_INTERVAL_MS = 3000

/** True once the backend has decided the order (no further polling needed). */
export function isOrderSettled(status: OrderStatus): boolean {
  return status !== 'created' && status !== 'awaiting_payment'
}

/**
 * Read one order and poll it until it settles.
 *
 * Returns a normal `useQuery` result, so the screen can render `pending` with a
 * QR code, `paid` with the success state, and `expired`/`failed` with a retry
 * action without extra state.
 */
export function useOrderStatus(publicId: Id | undefined) {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.orders.detail(publicId ?? ''),
    queryFn: () => api.orders.get(publicId as Id),
    enabled: Boolean(publicId),
    refetchInterval: (query) => {
      const status = query.state.data?.status
      // Poll until the first answer arrives, then only while still pending.
      return status === undefined || !isOrderSettled(status) ? ORDER_POLL_INTERVAL_MS : false
    },
  })
}

/**
 * Create a checkout order.
 *
 * The mutation is idempotent at the transport level, so a double tap or a retried
 * action reuses the same `Idempotency-Key` and cannot create two orders.
 */
export function useCreateOrder() {
  const api = useApiClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CreateOrderInput) => api.orders.create(input),
    onSuccess: (checkout: Checkout) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(checkout.order_public_id) })
    },
  })
}
