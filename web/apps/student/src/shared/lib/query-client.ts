import { QueryClient } from '@tanstack/react-query'

/**
 * Shared factory so the server-side dehydration and the client-side provider
 * use identical defaults (staleTime tiers, gcTime, retry policy).
 *
 * Data levels (architecture doc):
 *  - Global (me, grades, plans): long staleTime, set per query.
 *  - Module (lessons, progress): medium.
 *  - On-demand (detail, order status): default (short) / explicit polling.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        staleTime: 30_000,
        gcTime: 5 * 60_000,
      },
      mutations: {
        retry: 0,
      },
    },
  })
}