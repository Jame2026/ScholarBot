/**
 * AI tutor: ask (JSON or SSE stream), daily quota, and answer feedback.
 */
import type { ApiTransport } from '../core/fetcher'
import { ApiError, toApiError } from '../core/errors'
import { parseSseJson, readSseStream } from '../core/sse'
import type { Id } from '../core/wire'
import type { UsageSummary } from './billing'

/** Grade and subject narrow retrieval to one curriculum. */
export interface AskTutorInput {
  question: string
  grade_id?: number
  subject_id?: number
}

export interface TutorSource {
  lesson_id: Id
  section_id: Id | null
  lesson_title: string
  score: number
}

export interface TutorAnswer {
  conversation_id: Id
  message_id: Id
  content: string
  sources: TutorSource[]
  quota: UsageSummary
  /** The tutor declined (off-topic or unsafe); `content` explains why. */
  refused: boolean
  /** Answered from a fallback (weak retrieval or a cheaper model). */
  degraded: boolean
}

interface StreamDone {
  conversation_id: Id
  message_id: Id
  refused: boolean
  degraded: boolean
}

/** One SSE frame of `POST /tutor/stream`. */
export type TutorStreamEvent =
  | { type: 'sources'; data: TutorSource[] }
  | { type: 'quota'; data: UsageSummary }
  | { type: 'delta'; content: string }
  | { type: 'done'; data: StreamDone }
  | { type: 'error'; code: string; data?: Record<string, unknown> }

export type FeedbackRating = 'up' | 'down'

/** Kept for callers that record what they sent. */
export interface MessageFeedback {
  message_id: Id
  rating: FeedbackRating
  comment: string | null
}

export interface StreamRequestInit {
  headers: Record<string, string>
  body: unknown
  signal?: AbortSignal
}

export type StreamTransport = (path: string, init: StreamRequestInit) => Promise<Response>

export interface TutorEndpoints {
  ask: (input: AskTutorInput) => Promise<TutorAnswer>
  /** Streams frames to `onEvent` and resolves with the assembled answer. */
  streamAnswer: (
    input: AskTutorInput,
    onEvent: (event: TutorStreamEvent) => void,
  ) => Promise<TutorAnswer>
  usage: () => Promise<UsageSummary>
}

export interface FeedbackEndpoints {
  send: (messageId: Id, rating: FeedbackRating, comment?: string) => Promise<void>
}

export function createTutorEndpoints(http: ApiTransport, stream: StreamTransport): TutorEndpoints {
  return {
    ask: (input) => http.post<TutorAnswer>('/tutor/ask', input),
    usage: () => http.get<UsageSummary>('/tutor/usage'),
    streamAnswer: async (input, onEvent) => {
      const response = await stream('/tutor/stream', {
        headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json' },
        body: input,
      })
      if (!response.ok) throw await toApiError(response)

      let content = ''
      let sources: TutorSource[] = []
      let quota: UsageSummary | null = null
      for await (const frame of readSseStream(response.body)) {
        const event = parseSseJson<TutorStreamEvent>(frame.data)
        if (event === null) continue
        onEvent(event)
        switch (event.type) {
          case 'sources':
            sources = event.data
            break
          case 'quota':
            quota = event.data
            break
          case 'delta':
            content += event.content
            break
          case 'error':
            throw new ApiError(response.status, event.code, event.code)
          case 'done':
            if (quota === null) break
            return { ...event.data, content, sources, quota }
        }
      }
      throw new ApiError(response.status, 'stream_incomplete', 'The answer stream ended early')
    },
  }
}

export function createFeedbackEndpoints(http: ApiTransport): FeedbackEndpoints {
  return {
    send: async (messageId, rating, comment) => {
      await http.request<void>('POST', `/tutor/messages/${encodeURIComponent(messageId)}/feedback`, {
        body: { rating, comment: comment ?? '' },
      })
    },
  }
}
