import type { TutorSource, TutorStreamEvent } from '@scholarbot/api-client'
import { z } from 'zod'

/**
 * SSE parsing for the tutor answer stream.
 *
 * The stream comes from our own Route Handler but is still untrusted input:
 * every event is validated with Zod before it reaches React state. Parsing is a
 * pure function so it can be unit tested without a network or a browser stream.
 */

const tutorSourceSchema: z.ZodType<TutorSource> = z.object({
  lesson_id: z.string(),
  lesson_title_km: z.string(),
  lesson_title_en: z.string(),
  section_id: z.string().nullable(),
  score: z.number(),
})

const streamEventSchema: z.ZodType<TutorStreamEvent> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start'), message_id: z.string() }),
  z.object({ type: z.literal('delta'), text: z.string() }),
  z.object({ type: z.literal('sources'), sources: z.array(tutorSourceSchema) }),
  z.object({
    type: z.literal('done'),
    answer: z.object({
      message_id: z.string(),
      answer_md: z.string(),
      sources: z.array(tutorSourceSchema),
      answered_at: z.string(),
    }),
  }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
  }),
])

export interface SseParseResult {
  /** Valid events extracted from the buffer. */
  readonly events: TutorStreamEvent[]
  /** Trailing partial event that must be kept for the next chunk. */
  readonly rest: string
}

/**
 * Extracts complete `data:` frames from an SSE buffer.
 *
 * Incomplete trailing data is returned as `rest` and fed back in with the next
 * network chunk, so a multi-byte Khmer character split across chunks cannot
 * corrupt an event.
 */
export function parseSseChunk(buffer: string): SseParseResult {
  const frames = buffer.split(/\r?\n\r?\n/)
  const rest = frames.pop() ?? ''
  const events: TutorStreamEvent[] = []

  for (const frame of frames) {
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice('data:'.length).trimStart())
      .join('\n')

    if (data.length === 0) {
      continue
    }

    try {
      const parsed: unknown = JSON.parse(data)
      const result = streamEventSchema.safeParse(parsed)

      if (result.success) {
        events.push(result.data)
      }
    } catch {
      // A malformed frame is dropped; the answer keeps streaming.
    }
  }

  return { events, rest }
}

/** Serializes one event into an SSE frame (used by the Route Handler). */
export function serializeSseEvent(event: TutorStreamEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`
}
