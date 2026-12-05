'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'

import {
  DEFAULT_TELEGRAM_STATE,
  type TelegramControls,
  type TelegramUiState,
  type TelegramViewport,
} from './telegram-types'

/** Value published by `TelegramProvider` and consumed by `useTelegram()`. */
export interface TelegramContextValue {
  readonly state: TelegramUiState
  readonly controls: TelegramControls | null
  readonly updateState: (patch: Partial<TelegramUiState>) => void
  readonly updateViewport: (patch: Partial<TelegramViewport>) => void
  readonly setControls: (controls: TelegramControls | null) => void
}

export const TelegramContext = createContext<TelegramContextValue | null>(null)

export interface UseTelegramValue extends TelegramUiState {
  /** True when running inside the Telegram WebView. */
  readonly isTelegram: boolean
  /**
   * Imperative Telegram capabilities. Every method is a no-op outside Telegram,
   * so callers do not need an `if (isTelegram)` around each call.
   */
  readonly controls: TelegramControls
}

const NOOP_CONTROLS: TelegramControls = {
  showBackButton: () => undefined,
  hideBackButton: () => undefined,
  showMainButton: () => undefined,
  hideMainButton: () => undefined,
  setMainButtonLoading: () => undefined,
  hapticImpact: () => undefined,
  hapticSelection: () => undefined,
  hapticNotification: () => undefined,
  expand: () => undefined,
  close: () => undefined,
}

/**
 * Telegram Mini App state.
 *
 * Outside Telegram it returns safe defaults (system theme, no controls), which is what
 * lets the same screens render in a normal browser — the architecture requires a
 * browser fallback for anything Telegram provides (§8).
 */
export function useTelegram(): UseTelegramValue {
  const context = useContext(TelegramContext)
  const state = context?.state ?? DEFAULT_TELEGRAM_STATE

  return {
    ...state,
    isTelegram: state.available,
    controls: context?.controls ?? NOOP_CONTROLS,
  }
}

export interface Props {
  readonly children: React.ReactNode
}

/**
 * Holds the Mini App state that the SDK bridge publishes.
 *
 * Kept separate from the SDK itself so this module (and everything importing
 * `useTelegram`) never pulls `@telegram-apps/sdk` into the bundle: the SDK is only
 * imported by the dynamically loaded bridge in `telegram-sdk-bridge.tsx`.
 */
export function TelegramProvider({ children }: Props) {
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
