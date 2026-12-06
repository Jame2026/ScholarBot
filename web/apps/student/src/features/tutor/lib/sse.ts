import type { TutorSource, TutorStreamEvent, UsageSummary } from '@scholarbot/api-client'
import { z } from 'zod'

/**
 * Parsing and serialising the tutor SSE frames relayed by `/api/tutor/stream`.
 * Frames are validated before use: anything malformed is dropped, never rendered.
 */

const tutorSourceSchema: z.ZodType<TutorSource> = z.object({
  lesson_id: z.string(),
  section_id: z.string().nullable(),
  lesson_title: z.string(),
  score: z.number(),
})

const usageSchema: z.ZodType<UsageSummary> = z.object({
  key: z.string(),
  limit: z.number(),
  used: z.number(),
  remaining: z.number(),
})

const streamEventSchema: z.ZodType<TutorStreamEvent> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('sources'), data: z.array(tutorSourceSchema) }),
  z.object({ type: z.literal('quota'), data: usageSchema }),
  z.object({ type: z.literal('delta'), content: z.string() }),
  z.object({
    type: z.literal('done'),
    data: z.object({
      conversation_id: z.string(),
      message_id: z.string(),
      refused: z.boolean(),
      degraded: z.boolean(),
    }),
  }),
  z.object({ type: z.literal('error'), code: z.string(), data: z.record(z.string(), z.unknown()).optional() }),
])

export interface SseParseResult {
  readonly events: TutorStreamEvent[]
  /** Incomplete trailing text to prepend to the next chunk. */
  readonly rest: string
}

/** Splits buffered SSE text into complete, validated events. */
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
      const result = streamEventSchema.safeParse(JSON.parse(data))
      if (result.success) {
        events.push(result.data)
      }
    } catch {
      // A malformed frame is skipped; the stream continues.
    }
  }

  return { events, rest }
}

/** One SSE frame for an event. */
export function serializeSseEvent(event: TutorStreamEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
}
