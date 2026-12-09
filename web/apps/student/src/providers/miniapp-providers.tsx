'use client'

import dynamic from 'next/dynamic'

import { TelegramProvider } from './telegram-provider'
import { QueryProvider } from './query-provider'

/**
 * Loads the Telegram SDK bridge on the client only.
 *
 * `ssr: false` is required: the SDK reads Telegram-injected globals and must not
 * execute during server rendering. Keeping the import here means the rest of the
 * Mini App UI stays server-renderable and the SDK chunk is fetched only when the
 * Mini App shell mounts.
 */
const TelegramSdkBridge = dynamic(
  () => import('./telegram-sdk-bridge').then((module) => module.TelegramSdkBridge),
  { ssr: false },
)

export function MiniAppProviders({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <TelegramProvider>
        <TelegramSdkBridge />
        {children}
      </TelegramProvider>
    </QueryProvider>
  )
}
