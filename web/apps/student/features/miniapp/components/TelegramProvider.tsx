'use client'

import { useCallback, useMemo, useState } from 'react'

import { TelegramContext, type TelegramContextValue } from '../hooks/useTelegram'
import {
  DEFAULT_TELEGRAM_STATE,
  type TelegramControls,
  type TelegramUiState,
  type TelegramViewport,
} from '../types'

/**
 * Holds the Mini App state that the SDK bridge publishes.
 *
 * Kept separate from the SDK itself so this module (and everything importing
 * `useTelegram`) never pulls `@telegram-apps/sdk` into the bundle: the SDK is
 * only imported by the dynamically loaded bridge.
 */
export function TelegramProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<TelegramUiState>(DEFAULT_TELEGRAM_STATE)
  const [controls, setControls] = useState<TelegramControls | null>(null)

  const updateState = useCallback((patch: Partial<TelegramUiState>) => {
    setState((current) => ({ ...current, ...patch }))
  }, [])

  const updateViewport = useCallback((patch: Partial<TelegramViewport>) => {
    setState((current) => ({ ...current, viewport: { ...current.viewport, ...patch } }))
  }, [])

  const value = useMemo<TelegramContextValue>(
    () => ({ state, controls, updateState, updateViewport, setControls }),
    [controls, state, updateState, updateViewport],
  )

  return <TelegramContext.Provider value={value}>{children}</TelegramContext.Provider>
}
