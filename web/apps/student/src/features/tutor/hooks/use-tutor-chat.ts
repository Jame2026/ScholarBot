'use client'

import { useCallback, useRef, useState } from 'react'

import type { TutorStreamEvent } from '@scholarbot/api-client'

import { errorKeyFromCode, errorMessageKey } from '@/shared/lib/errors'

import { parseSseChunk } from '../lib/sse'
import { askTutorSchema } from '../schemas/ask-tutor-schema'
import {
  TUTOR_CLIENT_TIMEOUT_MS,
  createMessage,
  remainingQuota,
  type ChatMessage,
  type ChatStatus,
  type TutorQuota,
} from '../types'

interface UseTutorChatOptions {
  readonly initialQuota: TutorQuota
}

interface SendInput {
  readonly question: string
  readonly subjectId?: string
}

interface UseTutorChatValue {
  readonly messages: readonly ChatMessage[]
  readonly status: ChatStatus
  readonly errorKey: string | null
  readonly quota: TutorQuota
  readonly canAsk: boolean
  readonly send: (input: SendInput) => Promise<void>
  readonly clearError: () => void
}

/**
 * Tutor conversation state. Posts to the same-origin `/api/tutor/stream` relay
 * (the token stays in the httpOnly cookie) and folds SSE frames into the
 * assistant bubble as they arrive.
 */
export function useTutorChat({ initialQuota }: UseTutorChatOptions): UseTutorChatValue {
  const [messages, setMessages] = useState<readonly ChatMessage[]>([])
  const [status, setStatus] = useState<ChatStatus>('idle')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [quota, setQuota] = useState<TutorQuota>(initialQuota)
  const abortRef = useRef<AbortController | null>(null)

  const updateAssistant = useCallback(
    (assistantId: string, update: (message: ChatMessage) => ChatMessage) => {
      setMessages((current) =>
        current.map((message) => (message.id === assistantId ? update(message) : message)),
      )
    },
    [],
  )

  const applyEvent = useCallback(
    (event: TutorStreamEvent, assistantId: string) => {
      switch (event.type) {
        case 'sources':
          updateAssistant(assistantId, (message) => ({ ...message, sources: event.data }))
          return
        case 'quota':
          setQuota({ used: event.data.used, limit: event.data.limit })
          return
        case 'delta':
          updateAssistant(assistantId, (message) => ({
            ...message,
            content: message.content + event.content,
          }))
          return
        case 'done':
          updateAssistant(assistantId, (message) => ({
            ...message,
            messageId: event.data.message_id,
            streaming: false,
          }))
          return
        case 'error': {
          const key = errorKeyFromCode(event.code)
          setErrorKey(key)
          updateAssistant(assistantId, (message) => ({ ...message, streaming: false, errorKey: key }))
          return
        }
      }
    },
    [updateAssistant],
  )

  const send = useCallback(
    async ({ question, subjectId }: SendInput) => {
      const validation = askTutorSchema.safeParse({ question, subject_id: subjectId })
      if (!validation.success) {
        setErrorKey('errors.codes.validationError')
        return
      }
      if (quota.limit > 0 && remainingQuota(quota) === 0) {
        setErrorKey('errors.codes.quotaExceeded')
        return
      }

      const studentMessage = createMessage({ role: 'user', content: validation.data.question })
      const assistantMessage = createMessage({ role: 'assistant', content: '', streaming: true })
      setMessages((current) => [...current, studentMessage, assistantMessage])
      setStatus('streaming')
      setErrorKey(null)

      const controller = new AbortController()
      abortRef.current = controller
      const timeout = window.setTimeout(() => controller.abort(), TUTOR_CLIENT_TIMEOUT_MS)
      const fail = (key: string) => {
        setErrorKey(key)
        setStatus('error')
        updateAssistant(assistantMessage.id, (message) => ({
          ...message,
          streaming: false,
          errorKey: key,
        }))
      }

      try {
        const response = await fetch('/api/tutor/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(validation.data),
          signal: controller.signal,
        })

        if (!response.ok || !response.body) {
          fail(
            response.status === 401
              ? 'errors.codes.unauthorized'
              : response.status === 429
                ? 'errors.codes.quotaExceeded'
                : 'errors.codes.unknown',
          )
          return
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const { events, rest } = parseSseChunk(buffer)
          buffer = rest
          for (const event of events) applyEvent(event, assistantMessage.id)
        }
        buffer += decoder.decode()
        for (const event of parseSseChunk(`${buffer}\n\n`).events) {
          applyEvent(event, assistantMessage.id)
        }

        updateAssistant(assistantMessage.id, (message) => ({ ...message, streaming: false }))
        setStatus((current) => (current === 'streaming' ? 'idle' : current))
      } catch (error) {
        fail(
          error instanceof Error && error.name === 'AbortError'
            ? 'tutor.errors.timeout'
            : errorMessageKey(error),
        )
      } finally {
        window.clearTimeout(timeout)
        abortRef.current = null
      }
    },
    [applyEvent, quota, updateAssistant],
  )

  const clearError = useCallback(() => setErrorKey(null), [])

  return {
    messages,
    status,
    errorKey,
    quota,
    canAsk: !(quota.limit > 0 && remainingQuota(quota) === 0) && status !== 'streaming',
    send,
    clearError,
  }
}
