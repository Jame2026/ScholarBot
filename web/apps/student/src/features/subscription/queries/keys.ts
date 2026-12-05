/**
 * Subscription query keys.
 *
 * `plans` mirrors the Next.js cache tag so client and server invalidation agree.
 */
export const planKeys = {
  all: ['plans'] as const,
  list: () => [...planKeys.all, 'list'] as const,
  subscription: () => ['subscription', 'current'] as const,
  entitlements: () => ['subscription', 'entitlements'] as const,
}
