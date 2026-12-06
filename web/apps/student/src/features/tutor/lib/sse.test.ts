import { describe, expect, it } from 'vitest'

import type { TutorStreamEvent } from '@scholarbot/api-client'

import { parseSseChunk, serializeSseEvent } from './sse'

/**
 * The SSE parser is the boundary between the network and React state, so these
 * tests cover chunk splitting (mid-frame Khmer), malformed frames, and
 * round-tripping our own serializer.
 */
describe('parseSseChunk', () => {
  it('parses complete frames and keeps the trailing partial frame', () => {
    const buffer = [
      'event: quota',
      'data: {"type":"quota","data":{"key":"ai_questions_per_day","limit":5,"used":3,"remaining":2}}',
      '',
      'data: {"type":"delta","content":"សួស្តី"}',
      '',
      'data: {"type":"delta","con',
    ].join('\n')

    const { events, rest } = parseSseChunk(buffer)

    expect(events).toEqual([
      { type: 'quota', data: { key: 'ai_questions_per_day', limit: 5, used: 3, remaining: 2 } },
      { type: 'delta', content: 'សួស្តី' },
    ])
    expect(rest).toContain('"type":"delta"')
  })

  it('ignores malformed JSON and unknown event types instead of throwing', () => {
    const buffer = [
      'data: not-json',
      '',
      'data: {"type":"unknown_event"}',
      '',
      'data: {"type":"delta","content":"ok"}',
      '',
      '',
    ].join('\n')

    expect(parseSseChunk(buffer).events).toEqual([{ type: 'delta', content: 'ok' }])
  })

  it('parses an error event with its backend code', () => {
    const { events } = parseSseChunk('data: {"type":"error","code":"quota_exceeded"}\n\n')

    expect(events).toEqual([{ type: 'error', code: 'quota_exceeded' }])
  })

  it('round-trips sources and the terminal done event', () => {
    const sources: TutorStreamEvent = {
      type: 'sources',
      data: [{ lesson_id: '42', section_id: null, lesson_title: 'មេរៀន', score: 0.87 }],
    }
    const done: TutorStreamEvent = {
      type: 'done',
      data: { conversation_id: 'c_1', message_id: '501', refused: false, degraded: false },
    }

    const parsed = parseSseChunk(serializeSseEvent(sources) + serializeSseEvent(done))

    expect(parsed.events).toEqual([sources, done])
  })

  it('handles an empty buffer without producing events', () => {
    expect(parseSseChunk('')).toEqual({ events: [], rest: '' })
  })
})
