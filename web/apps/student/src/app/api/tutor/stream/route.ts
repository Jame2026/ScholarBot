import type { NextRequest } from 'next/server'

import type { TutorAnswer, TutorStreamEvent } from '@scholarbot/api-client'
import { splitKhmerSentences } from '@scholarbot/utils'

import { askTutorSchema } from '@/features/tutor'
import { serializeSseEvent } from '@/features/tutor'
import { getServerEnv } from '@/env'
import { errorResponse } from '@/server/http'
import { getUserApiClient } from '@/server/api'
import { isAuthenticated } from '@/server/session'

/** Streaming answer endpoint for the tutor chat. */

function sseStream(events: readonly TutorStreamEvent[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()

  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(serializeSseEvent(event)))
      }
      controller.close()
    },
  })
}

/** SSE response headers: never buffered, never cached, never transformed. */
const SSE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-store, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
}

/**
 * Answers a tutor question as Server-Sent Events.
 *
 * Why this shape: the shared API contract exposes the tutor answer as a complete
 * `POST /api/v1/tutor/ask` payload, so the BFF calls that endpoint with a hard timeout
 * and re-emits the answer as `start` → `delta`… → `sources` → `done` frames. Chunks are
 * split on Khmer sentence boundaries (`។`/`៕`) rather than on characters, so grapheme
 * clusters are never broken (FRONTEND_ARCHITECTURE.md §9.2). When a backend SSE endpoint
 * lands, only this function changes.
 *
 * Quota and auth failures are emitted as `error` events with stable codes: the client
 * maps them to Khmer copy via `shared/lib/errors` and never shows backend text.
 */
export async function POST(request: NextRequest): Promise<Response> {
  if (!(await isAuthenticated())) {
    return errorResponse('unauthorized', 401)
  }

  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return errorResponse('validation_failed', 400, 'errors.codes.validationError')
  }

  const parsed = askTutorSchema.safeParse(payload)

  if (!parsed.success) {
    return errorResponse('validation_failed', 422, 'errors.codes.validationError')
  }

  const env = getServerEnv()
  const api = getUserApiClient()

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined

  try {
    const answer: TutorAnswer = await Promise.race([
      api.tutor.ask({
        question: parsed.data.question,
        lesson_id: parsed.data.lesson_id,
        subject_id: parsed.data.subject_id,
        grade_id: parsed.data.grade_id,
      }),
      new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(Object.assign(new Error('tutor timeout'), { code: 'timeout' }))
        }, env.TUTOR_TIMEOUT_MS)
      }),
    ])

    const sentences = splitKhmerSentences(answer.answer_md)
    const events: TutorStreamEvent[] = [
      { type: 'start', message_id: answer.message_id },
      { type: 'delta', text: sentences.length > 0 ? (sentences[0] ?? '') : answer.answer_md },
      ...sentences.slice(1).map<TutorStreamEvent>((sentence) => ({
        type: 'delta',
        text: sentence,
      })),
      { type: 'sources', sources: answer.sources },
      { type: 'done', answer },
    ]

    return new Response(sseStream(events), { headers: { ...SSE_HEADERS } })
  } catch (error) {
    // The failure is reported as a stream event so the client's existing error handling
    // (which already listens on the SSE channel) shows the localized message.
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'internal_error'

    return new Response(sseStream([{ type: 'error', code, message: 'errors.generic' }]), {
      headers: { ...SSE_HEADERS },
    })
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle)
    }
  }
}
