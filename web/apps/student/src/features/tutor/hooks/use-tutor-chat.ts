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

interface UseTutorChatValue {
  readonly messages: readonly ChatMessage[]
  readonly status: ChatStatus
  /** i18n key for the last failure (Khmer copy is resolved by the component). */
  readonly errorKey: string | null
  readonly quota: TutorQuota
  readonly canAsk: boolean
  readonly send: (input: { question: string; lessonId?: string }) => Promise<void>
  readonly clearError: () => void
}

/**
 * Tutor conversation state and SSE streaming.
 *
 * This is the one place in the student app that talks to the streaming Route
 * Handler: components never call `fetch` directly (FRONTEND_ARCHITECTURE.md §4).
 * Timeouts and aborts are converted into i18n keys so the UI can render Khmer
 * error states instead of raw transport errors.
 */
export function useTutorChat({ initialQuota }: UseTutorChatOptions): UseTutorChatValue {
  const [messages, setMessages] = useState<readonly ChatMessage[]>([])
  const [status, setStatus] = useState<ChatStatus>('idle')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [quota, setQuota] = useState<TutorQuota>(initialQuota)
  const abortRef = useRef<AbortController | null>(null)

  const applyEvent = useCallback((event: TutorStreamEvent, assistantId: string) => {
    setMessages((current) =>
      current.map((message) => {
        if (message.id !== assistantId) {
          return message
        }

        switch (event.type) {
          case 'start':
            return { ...message, messageId: event.message_id }
          case 'delta':
            return { ...message, content: message.content + event.text }
          case 'sources':
            return { ...message, sources: event.sources }
          case 'done':
            return {
              ...message,
              content: event.answer.answer_md,
              messageId: event.answer.message_id,
              sources: event.answer.sources,
              streaming: false,
            }
          case 'error':
            return { ...message, streaming: false, errorKey: errorKeyFromCode(event.code) }
          default:
            return message
        }
      }),
    )
  }, [])

  const send = useCallback(
    async ({ question, lessonId }: { question: string; lessonId?: string }) => {
      const validation = askTutorSchema.safeParse({
        question,
        lesson_id: lessonId,
      })

      if (!validation.success) {
        setErrorKey('errors.validation')
        return
      }

      if (remainingQuota(quota) === 0) {
        setErrorKey('errors.quotaExceeded')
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

      try {
        const response = await fetch('/api/tutor/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            question: validation.data.question,
            lesson_id: validation.data.lesson_id,
          }),
          signal: controller.signal,
        })

        if (!response.ok || !response.body) {
          const key =
            response.status === 401
              ? 'errors.unauthorized'
              : response.status === 429
                ? 'errors.quotaExceeded'
                : 'errors.generic'

          setErrorKey(key)
          setStatus('error')
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantMessage.id
                ? { ...message, streaming: false, errorKey: key }
                : message,
            ),
          )
          return
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        for (;;) {
          const { done, value } = await reader.read()

          if (done) {
            break
          }

          buffer += decoder.decode(value, { stream: true })
          const { events, rest } = parseSseChunk(buffer)
          buffer = rest

          for (const event of events) {
            applyEvent(event, assistantMessage.id)
          }
        }

        buffer += decoder.decode()
        const tail = parseSseChunk(`${buffer}\n\n`)
        for (const event of tail.events) {
          applyEvent(event, assistantMessage.id)
        }

        setStatus('idle')
        setQuota((current) => ({ ...current, used: Math.min(current.limit, current.used + 1) }))
      } catch (error) {
        const key =
          error instanceof Error && error.name === 'AbortError'
            ? 'errors.timeout'
            : errorMessageKey(error)

        setErrorKey(key)
        setStatus('error')
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantMessage.id
              ? { ...message, streaming: false, errorKey: key }
              : message,
          ),
        )
      } finally {
        window.clearTimeout(timeout)
        abortRef.current = null
      }
    },
    [applyEvent, quota],
  )

  const clearError = useCallback(() => setErrorKey(null), [])

  return {
    messages,
    status,
    errorKey,
    quota,
    canAsk: remainingQuota(quota) > 0 && status !== 'streaming',
    send,
    clearError,
  }
}
