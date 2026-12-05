'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { clearMemoryToken } from '@/shared/lib/memory-token'
import { isTelegramEnvironment, readTelegramInitData } from '@/shared/lib/telegram-env'

import type { AuthResult, AuthStatus } from '../types'

interface UseTelegramAuthOptions {
  /** Skip the automatic exchange (e.g. a browser visitor without `initData`). */
  readonly auto?: boolean
}

interface UseTelegramAuthValue {
  readonly status: AuthStatus
  readonly errorKey: string | null
  readonly isTelegram: boolean
  /** Re-runs the handshake; safe to call more than once. */
  readonly authenticate: () => Promise<AuthResult>
}

/**
 * Mini App sign-in.
 *
 * Posts Telegram `initData` to the BFF Route Handler, which verifies it with the
 * backend and installs the httpOnly session cookie. No token is written to
 * storage: the cookie is the only credential, and the reload path simply re-runs
 * this exchange from `initData`.
 *
 * The automatic run is deferred to a microtask so the first render stays pure
 * (React 19 rejects synchronous state updates inside an effect).
 */
export function useTelegramAuth(options: UseTelegramAuthOptions = {}): UseTelegramAuthValue {
  const auto = options.auto ?? true
  const [status, setStatus] = useState<AuthStatus>('idle')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const inFlight = useRef(false)
  const isTelegram = isTelegramEnvironment()

  const authenticate = useCallback(async (): Promise<AuthResult> => {
    const initData = readTelegramInitData()

    if (!initData) {
      setStatus('idle')
      setErrorKey(null)
      return { authenticated: false, errorKey: null }
    }

    if (inFlight.current) {
      return { authenticated: false, errorKey: null }
    }

    inFlight.current = true
    setStatus('authenticating')
    setErrorKey(null)

    try {
      const response = await fetch('/api/auth/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ init_data: initData }),
      })

      if (!response.ok) {
        clearMemoryToken()
        const key = response.status === 401 ? 'errors.codes.unauthorized' : 'errors.codes.unknown'
        setStatus('error')
        setErrorKey(key)
        return { authenticated: false, errorKey: key }
      }

      setStatus('authenticated')
      return { authenticated: true, errorKey: null }
    } catch {
      clearMemoryToken()
      setStatus('error')
      setErrorKey('errors.codes.networkError')
      return { authenticated: false, errorKey: 'errors.codes.networkError' }
    } finally {
      inFlight.current = false
    }
  }, [])

  useEffect(() => {
    if (!auto || !isTelegram) {
      return
    }

    let cancelled = false

    // Deferred so the effect body itself does not trigger a cascading render.
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void authenticate()
      }
    })

    return () => {
      cancelled = true
    }
  }, [auto, authenticate, isTelegram])

  return { status, errorKey, isTelegram, authenticate }
}
