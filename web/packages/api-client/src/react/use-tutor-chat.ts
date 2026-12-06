/**
 * AI tutor chat hooks.
 *
 * The chat screen streams an answer over SSE, appends deltas as they arrive, then
 * reconciles with the `done` payload. Errors are exposed as a code so the UI can
 * map them to a localized message instead of rendering backend text
 * (FRONTEND_ARCHITECTURE.md §10).
 */

'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'

import { isApiError } from '../core/errors'
import type { Id } from '../core/wire'
import type { AskTutorInput, FeedbackRating, TutorAnswer, TutorSource } from '../endpoints/tutor'
import { queryKeys } from '../query-keys'
import { useApiClient } from './api-client-provider'

/** Question context: everything an {@link AskTutorInput} has except the question. */
export type TutorChatContext = Omit<AskTutorInput, 'question'>

/** One bubble in the chat transcript. */
export interface TutorChatMessage {
  id: string
  role: 'student' | 'tutor'
  text: string
  status: 'streaming' | 'done' | 'error'
  /** Lessons the answer cites; empty while streaming and for student messages. */
  sources: TutorSource[]
  /** Backend error code when `status` is `error`. */
  errorCode: string | null
}

/** What {@link useTutorChat} returns. */
export interface UseTutorChatResult {
  messages: TutorChatMessage[]
  /** True while an answer is streaming. */
  isStreaming: boolean
  /** Code of the last failed question, or `null`. */
  errorCode: string | null
  /** Send a question; resolves with the answer, or `null` when it failed. */
  ask: (question: string, context?: TutorChatContext) => Promise<TutorAnswer | null>
  /** Clear the transcript. */
  reset: () => void
}

/**
 * Own the tutor transcript for one chat session.
 *
 * Local `useState` (not the query cache) because a streaming answer is
 * high-frequency, per-component state; the quota/usage caches are the shared
 * server state.
 */
export function useTutorChat(): UseTutorChatResult {
  const api = useApiClient()
  const [messages, setMessages] = useState<TutorChatMessage[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const nextId = useRef(0)

  const reset = useCallback(() => {
    setMessages([])
    setErrorCode(null)
  }, [])

  const ask = useCallback(
    async (question: string, context: TutorChatContext = {}): Promise<TutorAnswer | null> => {
      const trimmed = question.trim()
      if (trimmed.length === 0 || isStreaming) return null

      nextId.current += 1
      const studentId = `student-${nextId.current}`
      nextId.current += 1
      const tutorId = `tutor-${nextId.current}`

      setErrorCode(null)
      setIsStreaming(true)
      setMessages((previous) => [
        ...previous,
        {
          id: studentId,
          role: 'student',
          text: trimmed,
          status: 'done',
          sources: [],
          errorCode: null,
        },
        { id: tutorId, role: 'tutor', text: '', status: 'streaming', sources: [], errorCode: null },
      ])

      /** Update just the streaming tutor bubble. */
      const patchTutor = (update: (message: TutorChatMessage) => TutorChatMessage) => {
        setMessages((previous) =>
          previous.map((message) => (message.id === tutorId ? update(message) : message)),
        )
      }

      try {
        const answer = await api.tutor.streamAnswer({ question: trimmed, ...context }, (event) => {
          if (event.type === 'delta') {
            patchTutor((message) => ({ ...message, text: message.text + event.content }))
          } else if (event.type === 'sources') {
            patchTutor((message) => ({ ...message, sources: event.data }))
          }
        })

        patchTutor((message) => ({
          ...message,
          text: answer.content,
          sources: answer.sources,
          status: 'done',
        }))

        return answer
      } catch (caught) {
        const code = isApiError(caught) ? caught.code : 'tutor_unavailable'
        setErrorCode(code)
        patchTutor((message) => ({ ...message, status: 'error', errorCode: code }))
        return null
      } finally {
        setIsStreaming(false)
      }
    },
    [api, isStreaming],
  )

  return { messages, isStreaming, errorCode, ask, reset }
}

/** Remaining daily tutor quota (same resource as `me.usage`). */
export function useTutorUsage() {
  const api = useApiClient()

  return useQuery({
    queryKey: queryKeys.tutor.usage(),
    queryFn: () => api.tutor.usage(),
  })
}

/** Input for {@link useTutorFeedback}. */
export interface SendTutorFeedbackInput {
  messageId: Id
  rating: FeedbackRating
  comment?: string
}

/** Rate one tutor answer. */
export function useTutorFeedback() {
  const api = useApiClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ messageId, rating, comment }: SendTutorFeedbackInput) =>
      api.feedback.send(messageId, rating, comment),
    onSuccess: (_result, { messageId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tutor.feedback(messageId) })
    },
  })
}
