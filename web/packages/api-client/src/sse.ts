/**
 * Server-Sent Events parsing for the tutor answer stream.
 *
 * Written as a pure, push-based parser so it can be unit tested without a
 * network and so the client stays a thin `fetch` wrapper. The wire format is
 * the standard SSE one (FRONTEND_ARCHITECTURE.md §9.2):
 *
 * ```
 * event: delta
 * data: {"text":"ស"}
 *
 * ```
 */

/**
 * One decoded SSE frame: the `event:` name (blank when absent) and the joined
 * `data:` payload. Multi-line `data:` fields are joined with `\n` per spec.
 */
export interface SseEvent {
  event: string
  data: string
}

/**
 * Incremental SSE parser.
 *
 * Feed it decoded text chunks with {@link push}; complete frames come back as
 * return values. Blank lines delimit frames; a partial frame is retained until
 * the next push or {@link flush}.
 */
export class SseParser {
  private buffer = ''

  /**
   * Append a chunk and return every frame completed by it.
   *
   * `\r\n` and `\r` are normalized to `\n` so CRLF servers work too.
   */
  push(chunk: string): SseEvent[] {
    this.buffer += chunk.replace(/\r\n?/g, '\n')

    const events: SseEvent[] = []
    let boundary = this.buffer.indexOf('\n\n')

    while (boundary !== -1) {
      const raw = this.buffer.slice(0, boundary)
      this.buffer = this.buffer.slice(boundary + 2)

      const parsed = this.parseFrame(raw)
      if (parsed) events.push(parsed)

      boundary = this.buffer.indexOf('\n\n')
    }

    return events
  }

  /**
   * Emit any trailing frame that arrived without a final blank line.
   *
   * Call once the response body is fully read so a truncated stream still
   * yields its last event.
   */
  flush(): SseEvent[] {
    const raw = this.buffer
    this.buffer = ''
    const parsed = this.parseFrame(raw)
    return parsed ? [parsed] : []
  }

  /** Parse one frame's lines; returns `null` for comment-only/empty frames. */
  private parseFrame(raw: string): SseEvent | null {
    if (raw.trim().length === 0) return null

    let event = ''
    const dataLines: string[] = []

    for (const line of raw.split('\n')) {
      // Lines beginning with `:` are comments (used as keep-alives).
      if (line.startsWith(':') || line.length === 0) continue

      const separator = line.indexOf(':')
      const field = separator === -1 ? line : line.slice(0, separator)
      // A single leading space after the colon is part of the wire format.
      const value = separator === -1 ? '' : line.slice(separator + 1).replace(/^ /, '')

      if (field === 'event') event = value
      else if (field === 'data') dataLines.push(value)
    }

    if (dataLines.length === 0) return null
    return { event, data: dataLines.join('\n') }
  }
}

/**
 * Decode a JSON `data:` payload.
 *
 * Returns `null` instead of throwing so a malformed frame cannot break a chat
 * stream that is otherwise working.
 */
export function parseSseJson<T>(data: string): T | null {
  try {
    return JSON.parse(data) as T
  } catch {
    return null
  }
}

/**
 * Iterate a `fetch` response body as SSE frames.
 *
 * Falls back to emitting one synthetic frame when the body is not a readable
 * stream (for example a test double returning a plain `Response`).
 */
export async function* readSseStream(
  body: ReadableStream<Uint8Array> | null,
): AsyncGenerator<SseEvent> {
  if (!body) return

  const reader = body.getReader()
  const decoder = new TextDecoder()
  const parser = new SseParser()

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      for (const event of parser.push(decoder.decode(value, { stream: true }))) {
        yield event
      }
    }
    const tail = decoder.decode()
    if (tail.length > 0) {
      for (const event of parser.push(tail)) yield event
    }
    for (const event of parser.flush()) yield event
  } finally {
    reader.releaseLock()
  }
}
