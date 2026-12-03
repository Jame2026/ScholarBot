/**
 * Checkout query keys.
 *
 * The order id is part of the key so two tabs polling different orders can never
 * share a cache entry.
 */
export const checkoutKeys = {
  all: ['checkout'] as const,
  order: (orderId: string) => [...checkoutKeys.all, 'order', orderId] as const,
}
