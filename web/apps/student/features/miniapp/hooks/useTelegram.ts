'use client'

import { createContext, useContext } from 'react'

import {
  DEFAULT_TELEGRAM_STATE,
  type TelegramControls,
  type TelegramUiState,
  type TelegramViewport,
} from '../types'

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
 * Outside Telegram it returns safe defaults (system theme, no controls), which is
 * what lets the same screens render in a normal browser — the architecture
 * requires a browser fallback for anything Telegram provides (§8).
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
