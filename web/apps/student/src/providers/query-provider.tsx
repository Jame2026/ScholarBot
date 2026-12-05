'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'

/**
 * TanStack Query provider.
 *
 * Only interactive screens (tutor chat, checkout polling, Mini App screens) need
 * client data, so the provider is mounted by the authenticated app shell and the
 * Mini App shell rather than the root layout. That keeps marketing pages free of
 * the Query runtime.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Checkout polling drives freshness explicitly; retries would only
            // delay the visible failure state.
            retry: 1,
            refetchOnWindowFocus: true,
            staleTime: 0,
          },
        },
      }),
  )

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
