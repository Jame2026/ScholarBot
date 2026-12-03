/**
 * Khmer text helpers.
 *
 * Khmer has no spaces between words and stacks vowels/subscripts, so counting
 * code units (or even code points) is wrong. Every length-sensitive helper here
 * segments with `Intl.Segmenter` in `grapheme` mode (CONVENTIONS.md §10).
 */

/** Matches the Khmer script block plus Khmer symbols (U+1780-U+17FF, U+19E0-U+19FF). */
const KHMER_PATTERN = /[\u1780-\u17FF\u19E0-\u19FF]/u

/** Sentence terminators: Khmer khan/baht, ASCII enders, and newlines. */
const SENTENCE_TERMINATORS = new Set(['។', '៕', '!', '?', '.', '\n', '\r'])

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/**
 * Normalize Khmer text to Unicode NFC before storing, hashing, or comparing it.
 *
 * NFC is the canonical form the backend requires; zero-width characters are
 * deliberately preserved because they carry meaning in Khmer clusters.
 */
export function normalizeKhmer(input: string): string {
  return input.normalize('NFC')
}

/**
 * Count user-perceived characters (grapheme clusters), not code units.
 *
 * `"ក្សា"` is one grapheme even though it is several code points.
 */
export function countGraphemes(input: string): number {
  if (input.length === 0) return 0
  return [...graphemeSegmenter.segment(input)].length
}

/**
 * Keep at most `maxGraphemes` user-perceived characters.
 *
 * Prefer CSS `line-clamp` for layout truncation; use this only when code must
 * actually shorten a string (for example an SMS-style preview).
 */
export function truncateGrapheme(input: string, maxGraphemes: number): string {
  if (maxGraphemes <= 0) return ''
  const segments = [...graphemeSegmenter.segment(input)]
  if (segments.length <= maxGraphemes) return input
  return segments
    .slice(0, maxGraphemes)
    .map((segment) => segment.segment)
    .join('')
}

/**
 * Truncate to at most `maxGraphemes`, appending an ellipsis when text was cut.
 *
 * The ellipsis is counted against the budget, so the result never exceeds
 * `maxGraphemes` grapheme clusters.
 */
export function truncateWithEllipsis(
  input: string,
  maxGraphemes: number,
  ellipsis = '…',
): string {
  if (maxGraphemes <= 0) return ''
  if (countGraphemes(input) <= maxGraphemes) return input

  const ellipsisLength = countGraphemes(ellipsis)
  if (ellipsisLength >= maxGraphemes) return truncateGrapheme(ellipsis, maxGraphemes)

  const budget = maxGraphemes - ellipsisLength
  return truncateGrapheme(input, budget) + ellipsis
}

/** True when the string contains at least one Khmer character. */
export function hasKhmer(input: string): boolean {
  return KHMER_PATTERN.test(input)
}

/**
 * Split text into sentences on `។`, `៕`, `!`, `?`, `.`, and newlines.
 *
 * Terminators stay attached to the sentence they close (so `"សួស្តី។"` keeps
 * its khan) and blank segments are dropped. Words are never split on spaces.
 */
export function splitKhmerSentences(input: string): string[] {
  const sentences: string[] = []
  let current = ''

  for (const character of input) {
    if (SENTENCE_TERMINATORS.has(character)) {
      const sentence = (current + character).trim()
      if (sentence.length > 0) sentences.push(sentence)
      current = ''
      continue
    }
    current += character
  }

  const tail = current.trim()
  if (tail.length > 0) sentences.push(tail)
  return sentences
}
