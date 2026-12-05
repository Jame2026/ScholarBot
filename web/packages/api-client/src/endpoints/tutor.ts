/**
 * AI tutor: question answering (JSON and SSE), quota usage, and message feedback.
 *
 * Answers are asynchronous — the chat screen consumes the SSE stream and renders
 * sanitized Markdown only (FRONTEND_ARCHITECTURE.md §9.2). Sources are lesson
 * links, never raw model citations.
 */

import type { ApiTransport } from '../core/fetcher'
import { ApiError, toApiError } from '../core/errors'
import { parseSseJson, readSseStream } from '../core/sse'
import type { Id, IsoDateTime } from '../core/wire'
import type { UsageSummary } from './billing'

/** Input for asking the tutor. */
export interface AskTutorInput {
  question: string
  lesson_id?: Id
  subject_id?: Id
  grade_id?: Id
}

/** A lesson the tutor's answer cites. */
export interface TutorSource {
  lesson_id: Id
  lesson_title_km: string
  lesson_title_en: string
  section_id: Id | null
  score: number
}

/** A completed tutor answer. */
export interface TutorAnswer {
  message_id: Id
  answer_md: string
  sources: TutorSource[]
  answered_at: IsoDateTime
}

/**
 * One event from the tutor SSE stream.
 *
 * Discriminated by `type`; `delta` carries incremental text and `done` the
 * final answer so a client can stream and then reconcile.
 */
export type TutorStreamEvent =
  | { type: 'start'; message_id: Id }
  | { type: 'delta'; text: string }
  | { type: 'sources'; sources: TutorSource[] }
  | { type: 'done'; answer: TutorAnswer }
  | { type: 'error'; code: string; message: string }

/** Stored feedback on a tutor message. */
export interface MessageFeedback {
  message_id: Id
  rating: 1 | -1
  comment: string | null
  created_at: IsoDateTime
}

/** Raw request shape the streaming transport accepts. */
export interface StreamRequestInit {
  headers: Record<string, string>
  body: unknown
  signal?: AbortSignal
}

/**
 * Low-level `fetch` seam used for SSE.
 *
 * `request()` decodes JSON, which is the wrong shape for `text/event-stream`, so
 * the client exposes this narrower seam instead of leaking `fetch` to features.
 */
export type StreamTransport = (path: string, init: StreamRequestInit) => Promise<Response>

/** Tutor namespace. */
export interface TutorEndpoints {
  /** Ask and wait for the full answer (no streaming). */
  ask: (input: AskTutorInput) => Promise<TutorAnswer>
  /** Stream an answer over SSE, invoking `onEvent` per frame. */
  streamAnswer: (
    input: AskTutorInput,
    onEvent: (event: TutorStreamEvent) => void,
  ) => Promise<TutorAnswer>
  /** Daily tutor quota snapshot (same resource as `me.usage`). */
  usage: () => Promise<UsageSummary>
}

/** Feedback namespace. */
export interface FeedbackEndpoints {
  /** Rate one tutor answer (`1` helpful, `-1` not). */
  send: (messageId: Id, rating: 1 | -1, comment?: string) => Promise<MessageFeedback>
}

/** Build the tutor endpoints on top of the shared transport. */
export function createTutorEndpoints(http: ApiTransport, stream: StreamTransport): TutorEndpoints {
  return {
    ask: (input) => http.post<TutorAnswer>('/tutor/ask', input),
    usage: () => http.get<UsageSummary>('/me/usage'),
    streamAnswer: async (input, onEvent) => {
      const response = await stream('/tutor/stream', {
        headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json' },
        body: input,
      })

      if (!response.ok) throw await toApiError(response)

      let answer: TutorAnswer | null = null

      for await (const frame of readSseStream(response.body)) {
        const payload = parseSseJson<TutorStreamEvent>(frame.data)
        if (payload === null) continue

        onEvent(payload)
        if (payload.type === 'done') answer = payload.answer
        if (payload.type === 'error') {
          throw new ApiError(response.status, payload.code, payload.message)
        }
      }

      if (answer === null) {
        throw new ApiError(response.status, 'stream_incomplete', 'The answer stream ended early')
      }

      return answer
    },
  }
}

/** Build the feedback endpoints on top of the shared transport. */
export function createFeedbackEndpoints(http: ApiTransport): FeedbackEndpoints {
  return {
    send: (messageId, rating, comment) =>
      http.post<MessageFeedback>('/feedback', {
        message_id: messageId,
        rating,
        ...(comment === undefined ? {} : { comment }),
      }),
  }
}
