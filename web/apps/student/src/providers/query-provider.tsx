'use client'

import { HydrationBoundary, QueryClientProvider, type DehydratedState } from '@tanstack/react-query'
import { useState } from 'react'

import { createQueryClient } from '@/shared/lib/query-client'

export interface QueryProviderProps {
  readonly children: React.ReactNode
  readonly dehydratedState?: DehydratedState
}

/**
 * TanStack Query provider.
 *
 * Mounted by the authenticated app shell and the Mini App shell so interactive
 * screens share one cache. Marketing pages stay free of the Query runtime.
 *
 * `dehydratedState` lets Server Components prime the cache with global data
 * (me, grades, usage) so client hooks read from cache without a refetch.
 */
export function QueryProvider({ children, dehydratedState }: QueryProviderProps) {
  const [client] = useState(() => createQueryClient())

  return (
    <QueryClientProvider client={client}>
      <HydrationBoundary state={dehydratedState}>{children}</HydrationBoundary>
    </QueryClientProvider>
  )
}