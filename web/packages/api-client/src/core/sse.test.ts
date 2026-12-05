import { describe, expect, it } from 'vitest'

import { parseSseJson, readSseStream, SseParser } from './sse'

describe('SseParser', () => {
  it('parses a complete frame', () => {
    const parser = new SseParser()
    const events = parser.push('event: delta\ndata: {"text":"hi"}\n\n')

    expect(events).toEqual([{ event: 'delta', data: '{"text":"hi"}' }])
  })

  it('parses multiple frames from one chunk', () => {
    const parser = new SseParser()
    const events = parser.push('event: a\ndata: 1\n\nevent: b\ndata: 2\n\n')

    expect(events).toEqual([
      { event: 'a', data: '1' },
      { event: 'b', data: '2' },
    ])
  })

  it('buffers a frame split across chunks', () => {
    const parser = new SseParser()

    expect(parser.push('event: delta\ndata: {"te')).toEqual([])
    expect(parser.push('xt":"hi"}\n\n')).toEqual([{ event: 'delta', data: '{"text":"hi"}' }])
  })

  it('buffers a frame split at the frame boundary', () => {
    const parser = new SseParser()

    expect(parser.push('event: done\ndata: {}\n')).toEqual([])
    expect(parser.push('\n')).toEqual([{ event: 'done', data: '{}' }])
  })

  it('normalizes CRLF line endings', () => {
    const parser = new SseParser()
    const events = parser.push('event: delta\r\ndata: hello\r\n\r\n')

    expect(events).toEqual([{ event: 'delta', data: 'hello' }])
  })

  it('joins multi-line data fields with newlines', () => {
    const parser = new SseParser()
    const events = parser.push('event: delta\ndata: line1\ndata: line2\n\n')

    expect(events).toEqual([{ event: 'delta', data: 'line1\nline2' }])
  })

  it('strips exactly one leading space after the colon', () => {
    const parser = new SseParser()
    expect(parser.push('data:  two spaces\n\n')).toEqual([{ event: '', data: ' two spaces' }])
  })

  it('ignores comment and keep-alive lines', () => {
    const parser = new SseParser()
    const events = parser.push(': keep-alive\n\nevent: delta\ndata: ok\n\n')

    expect(events).toEqual([{ event: 'delta', data: 'ok' }])
  })

  it('returns no event for a frame with only an event name', () => {
    const parser = new SseParser()
    expect(parser.push('event: ping\n\n')).toEqual([])
  })

  it('defaults the event name to an empty string', () => {
    const parser = new SseParser()
    expect(parser.push('data: hello\n\n')).toEqual([{ event: '', data: 'hello' }])
  })

  it('flushes a trailing frame without a blank line', () => {
    const parser = new SseParser()

    expect(parser.push('event: done\ndata: {"ok":true}')).toEqual([])
    expect(parser.flush()).toEqual([{ event: 'done', data: '{"ok":true}' }])
  })

  it('returns nothing from flush when the buffer is empty', () => {
    const parser = new SseParser()
    expect(parser.flush()).toEqual([])
  })

  it('handles Khmer payloads without corrupting them', () => {
    const parser = new SseParser()
    const events = parser.push('event: delta\ndata: {"text":"សួស្តីពិភពលោក"}\n\n')

    expect(parseSseJson<{ text: string }>(events[0]?.data ?? '')?.text).toBe('សួស្តីពិភពលោក')
  })
})

describe('parseSseJson', () => {
  it('parses valid JSON', () => {
    expect(parseSseJson<{ a: number }>('{"a":1}')).toEqual({ a: 1 })
  })

  it('returns null for malformed JSON instead of throwing', () => {
    expect(parseSseJson('{not json')).toBeNull()
    expect(parseSseJson('')).toBeNull()
  })
})

describe('readSseStream', () => {
  /** Build a ReadableStream from string chunks. */
  function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder()
    return new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
        controller.close()
      },
    })
  }

  it('yields events across chunk boundaries', async () => {
    const stream = streamOf(['event: a\ndata: 1\n\nevent: b\n', 'data: 2\n\n'])

    const events = []
    for await (const event of readSseStream(stream)) events.push(event)

    expect(events).toEqual([
      { event: 'a', data: '1' },
      { event: 'b', data: '2' },
    ])
  })

  it('yields a trailing frame at end of stream', async () => {
    const stream = streamOf(['event: done\ndata: tail'])

    const events = []
    for await (const event of readSseStream(stream)) events.push(event)

    expect(events).toEqual([{ event: 'done', data: 'tail' }])
  })

  it('yields nothing for a null body', async () => {
    const events = []
    for await (const event of readSseStream(null)) events.push(event)
    expect(events).toEqual([])
  })

  it('reassembles multi-byte Khmer characters split across chunks', async () => {
    const encoder = new TextEncoder()
    const payload = 'event: delta\ndata: {"text":"មេរៀន"}\n\n'
    const bytes = encoder.encode(payload)
    // Split in the middle of a multi-byte Khmer character.
    const splitAt = Math.floor(bytes.length / 2)

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, splitAt))
        controller.enqueue(bytes.slice(splitAt))
        controller.close()
      },
    })

    const events = []
    for await (const event of readSseStream(stream)) events.push(event)

    expect(events).toHaveLength(1)
    expect(parseSseJson<{ text: string }>(events[0]?.data ?? '')?.text).toBe('មេរៀន')
  })
})
