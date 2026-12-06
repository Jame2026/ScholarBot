import type { NextRequest } from 'next/server'

import type { TutorStreamEvent } from '@scholarbot/api-client'

import { getServerEnv } from '@/env'
import { askTutorSchema, serializeSseEvent } from '@/features/tutor'
import { getUserApiClient } from '@/server/api'
import { errorResponse } from '@/server/http'
import { getMe } from '@/server/session'

/**
 * Same-origin relay for the tutor SSE stream. The browser never holds the
 * backend token: this handler reads it from the httpOnly cookie, calls the
 * backend stream, and re-emits each validated frame as it arrives. Failures
 * become an `error` frame with only the stable code.
 */

const SSE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-store, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
}

function errorCode(error: unknown): string {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : 'internal_error'
}

export async function POST(request: NextRequest): Promise<Response> {
  const me = await getMe()
  if (!me) {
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

  const gradeId = parsed.data.grade_id ?? me.grade_id ?? undefined
  const input = {
    question: parsed.data.question,
    grade_id: gradeId ? Number(gradeId) : undefined,
    subject_id: parsed.data.subject_id ? Number(parsed.data.subject_id) : undefined,
  }

  const api = getUserApiClient()
  const encoder = new TextEncoder()
  const timeoutMs = getServerEnv().TUTOR_TIMEOUT_MS

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sentError = false
      const emit = (event: TutorStreamEvent) => {
        if (event.type === 'error') sentError = true
        controller.enqueue(encoder.encode(serializeSseEvent(event)))
      }
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        await Promise.race([
          api.tutor.streamAnswer(input, emit),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(Object.assign(new Error('tutor timeout'), { code: 'timeout' })),
              timeoutMs,
            )
          }),
        ])
      } catch (error) {
        if (!sentError) emit({ type: 'error', code: errorCode(error) })
      } finally {
        if (timer) clearTimeout(timer)
        controller.close()
      }
    },
  })

  return new Response(stream, { headers: { ...SSE_HEADERS } })
}
