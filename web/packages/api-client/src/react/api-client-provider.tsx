/**
 * The API client context for client components.
 *
 * Hooks in `./react/*` never build their own client: one client lives at the app
 * root (created once per session, holding the token getter) and every hook reads
 * it here. That keeps cookies/token refresh in one place instead of one client
 * per component (FRONTEND_ARCHITECTURE.md §4).
 */

'use client'

import { createContext, useContext, type ReactNode } from 'react'

import type { ApiClient } from '../core/fetcher'

const ApiClientContext = createContext<ApiClient | null>(null)

/** Props for {@link ApiClientProvider}. */
export interface ApiClientProviderProps {
  /** The client to expose to descendant hooks. Create it once, above the tree. */
  client: ApiClient
  children: ReactNode
}

/**
 * Provide one {@link ApiClient} to every hook below it.
 *
 * ```tsx
 * <ApiClientProvider client={api}>
 *   <TutorChat />
 * </ApiClientProvider>
 * ```
 */
export function ApiClientProvider({ client, children }: ApiClientProviderProps) {
  return <ApiClientContext.Provider value={client}>{children}</ApiClientContext.Provider>
}

/**
 * Read the provided client.
 *
 * Throws when no provider is mounted: a missing provider is a wiring bug, and
 * silently creating an unauthenticated client would surface later as a confusing
 * 401 instead of a stack trace pointing at the tree.
 */
export function useApiClient(): ApiClient {
  const client = useContext(ApiClientContext)

  if (client === null) {
    throw new Error('useApiClient must be used within an <ApiClientProvider>')
  }

  return client
}
