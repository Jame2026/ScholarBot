import type { TutorAnswer, TutorStreamEvent } from '@scholarbot/api-client'
import { splitKhmerSentences } from '@scholarbot/utils'

import { askTutorSchema } from '@/features/tutor-chat'
import { serializeSseEvent } from '@/features/tutor-chat'
import { NO_STORE, getServerApiClient } from '@/lib/api-server'
import { isAuthenticated } from '@/lib/auth'
import { getServerEnv } from '@/lib/env'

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

function errorEvents(code: string, message: string): TutorStreamEvent[] {
  return [{ type: 'error', code, message }]
}

/**
 * Answers a tutor question as Server-Sent Events.
 *
 * Why this shape: the shared API contract exposes the tutor answer as a complete
 * `POST /api/v1/tutor/ask` payload (plus a browser-side stream helper), so the BFF
 * calls the non-streaming endpoint with a hard timeout and re-emits the answer as
 * `start` → `delta`… → `sources` → `done` frames. Chunks are split on Khmer
 * sentence boundaries (`។`/`�៕`) rather than on characters, so clusters are never
 * broken. When a backend SSE endpoint lands, only this function changes.
 *
 * Quota and auth failures are emitted as `error` events with stable codes: the
 * client maps them to Khmer copy via `lib/errors.ts` and never shows backend text.
 */
export async function POST(request: Request): Promise<Response> {
  if (!(await isAuthenticated())) {
    return Response.json(
      { error: { code: 'unauthorized', message: 'errors.unauthorized' } },
      { status: 401 },
    )
  }

  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return Response.json(
      { error: { code: 'validation_failed', message: 'Body must be JSON' } },
      { status: 400 },
    )
  }

  const parsed = askTutorSchema.safeParse(payload)

  if (!parsed.success) {
    return Response.json(
      { error: { code: 'validation_failed', message: 'Invalid question' } },
      { status: 422 },
    )
  }

  const env = getServerEnv()
  const api = getServerApiClient(NO_STORE)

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

    return new Response(sseStream(events), {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'internal_error'

    return new Response(sseStream(errorEvents(code, 'errors.generic')), {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
      },
    })
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle)
    }
  }
}
