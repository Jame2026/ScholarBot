import { describe, expect, it } from 'vitest'

import { parseSseChunk, serializeSseEvent } from './sse'

/**
 * The SSE parser is the boundary between the network and React state, so these
 * tests cover chunk splitting (mid-frame UTF-8 Khmer), malformed frames, and
 * round-tripping our own serializer.
 */
describe('parseSseChunk', () => {
  it('parses complete frames and keeps the trailing partial frame', () => {
    const buffer = [
      'data: {"type":"start","message_id":"msg_1"}',
      '',
      'data: {"type":"delta","text":"សួស្តី"}',
      '',
      'data: {"type":"delta","te',
    ].join('\n')

    const { events, rest } = parseSseChunk(buffer)

    expect(events).toHaveLength(2)
    expect(events[0]).toEqual({ type: 'start', message_id: 'msg_1' })
    expect(events[1]).toEqual({ type: 'delta', text: 'សួស្តី' })
    expect(rest).toContain('"type":"delta"')
  })

  it('ignores malformed JSON and unknown event types instead of throwing', () => {
    // A trailing blank line terminates the final frame; without it the last
    // `data:` line is an incomplete frame and must stay in `rest`.
    const buffer = [
      'data: not-json',
      '',
      'data: {"type":"unknown_event"}',
      '',
      'data: {"type":"delta","text":"ok"}',
      '',
      '',
    ].join('\n')

    const { events } = parseSseChunk(buffer)

    expect(events).toEqual([{ type: 'delta', text: 'ok' }])
  })

  it('parses an error event with its backend code', () => {
    const buffer = 'data: {"type":"error","code":"quota_exceeded","message":"no quota"}\n\n'
    const { events } = parseSseChunk(buffer)

    expect(events).toEqual([
      { type: 'error', code: 'quota_exceeded', message: 'no quota' },
    ])
  })

  it('parses the terminal done event with sources', () => {
    const event = {
      type: 'done' as const,
      answer: {
        message_id: 'msg_2',
        answer_md: 'ចម្លើយ',
        answered_at: '2026-01-01T00:00:00Z',
        sources: [
          {
            lesson_id: 'lesson_1',
            lesson_title_km: 'មេរៀន',
            lesson_title_en: 'Lesson',
            section_id: null,
            score: 0.87,
          },
        ],
      },
    }

    const parsed = parseSseChunk(`${serializeSseEvent(event)}\n`)

    expect(parsed.events).toEqual([event])
  })

  it('handles an empty buffer without producing events', () => {
    expect(parseSseChunk('')).toEqual({ events: [], rest: '' })
  })
})
