import { describe, expect, it } from 'vitest'

import {
  countGraphemes,
  hasKhmer,
  normalizeKhmer,
  splitKhmerSentences,
  truncateGrapheme,
  truncateWithEllipsis,
} from './khmer'

describe('normalizeKhmer', () => {
  it('returns NFC text unchanged when already composed', () => {
    const text = 'សួស្តីពិភពលោក'
    expect(normalizeKhmer(text)).toBe(text)
    expect(normalizeKhmer(text).normalize('NFC')).toBe(normalizeKhmer(text))
  })

  it('composes a decomposed sequence to NFC', () => {
    // "é" as e + combining acute (U+0065 U+0301) must become U+00E9.
    expect(normalizeKhmer('e\u0301')).toBe('\u00E9')
    expect(normalizeKhmer('e\u0301').length).toBe(1)
  })

  it('is idempotent', () => {
    const text = 'ក\u17D2\u1798\u17C2រ'
    expect(normalizeKhmer(normalizeKhmer(text))).toBe(normalizeKhmer(text))
  })

  it('preserves zero-width characters rather than stripping them', () => {
    const withZws = 'ក\u200Bខ'
    expect(normalizeKhmer(withZws)).toContain('\u200B')
  })
})

describe('countGraphemes', () => {
  it('counts Khmer clusters, not code units', () => {
    // "ក្សា" is a base + subscript + vowel: 1 grapheme, 4 code points.
    const cluster = 'ក្សា'
    expect(cluster.length).toBe(4)
    expect(countGraphemes(cluster)).toBe(1)
  })

  it('counts Latin text per character', () => {
    expect(countGraphemes('hello')).toBe(5)
    expect(countGraphemes('')).toBe(0)
  })

  it('counts an emoji with a variation selector as one grapheme', () => {
    expect(countGraphemes('❤️')).toBe(1)
  })

  it('counts mixed Khmer and digits', () => {
    // "មេរៀន" is three clusters (មេ / រៀ / ន), then a space and two digits.
    expect(countGraphemes('មេរៀន ០១')).toBe(6)
  })
})

describe('truncateGrapheme', () => {
  it('keeps Khmer clusters intact', () => {
    expect(truncateGrapheme('ក្សារ', 1)).toBe('ក្សា')
    expect(truncateGrapheme('ក្សារ', 2)).toBe('ក្សារ')
  })

  it('returns the input when it already fits', () => {
    expect(truncateGrapheme('hello', 10)).toBe('hello')
  })

  it('returns an empty string for a non-positive budget', () => {
    expect(truncateGrapheme('hello', 0)).toBe('')
    expect(truncateGrapheme('hello', -3)).toBe('')
  })
})

describe('truncateWithEllipsis', () => {
  it('appends an ellipsis when text is cut and respects the budget', () => {
    const result = truncateWithEllipsis('សួស្តីពិភពលោក', 4)
    expect(countGraphemes(result)).toBe(4)
    expect(result.endsWith('…')).toBe(true)
  })

  it('leaves text that fits untouched', () => {
    expect(truncateWithEllipsis('short', 10)).toBe('short')
  })

  it('handles a budget smaller than the ellipsis', () => {
    expect(countGraphemes(truncateWithEllipsis('hello world', 1))).toBe(1)
    expect(truncateWithEllipsis('hello', 0)).toBe('')
  })

  it('supports a custom ellipsis', () => {
    expect(truncateWithEllipsis('abcdef', 4, '...')).toBe('a...')
  })
})

describe('hasKhmer', () => {
  it('detects Khmer script', () => {
    expect(hasKhmer('សួស្តី')).toBe(true)
    expect(hasKhmer('មេរៀន ០១')).toBe(true)
    expect(hasKhmer('hello')).toBe(false)
    expect(hasKhmer('123 !?')).toBe(false)
    expect(hasKhmer('')).toBe(false)
  })

  it('detects mixed text', () => {
    expect(hasKhmer('Lesson មេរៀន 1')).toBe(true)
  })
})

describe('splitKhmerSentences', () => {
  it('splits on the Khmer khan and keeps it attached', () => {
    expect(splitKhmerSentences('សួស្តី។ខ្ញុំសុខសប្បាយ។')).toEqual([
      'សួស្តី។',
      'ខ្ញុំសុខសប្បាយ។',
    ])
  })

  it('splits on the Khmer baht sign', () => {
    expect(splitKhmerSentences('ចប់ហើយ៕')).toEqual(['ចប់ហើយ៕'])
    expect(splitKhmerSentences('មួយ៕ពីរ៕')).toEqual(['មួយ៕', 'ពីរ៕'])
  })

  it('splits on ASCII terminators and newlines', () => {
    expect(splitKhmerSentences('One. Two! Three?')).toEqual(['One.', 'Two!', 'Three?'])
    // Newlines terminate a sentence and are trimmed off the result.
    expect(splitKhmerSentences('Line one\nLine two')).toEqual(['Line one', 'Line two'])
  })

  it('keeps a trailing sentence without a terminator', () => {
    expect(splitKhmerSentences('ខ្ញុំទៅសាលា។ បន្ទាប់មក')).toEqual([
      'ខ្ញុំទៅសាលា។',
      'បន្ទាប់មក',
    ])
  })

  it('drops empty segments from repeated terminators and blank input', () => {
    expect(splitKhmerSentences('មួយ។។ពីរ')).toEqual(['មួយ។', '។', 'ពីរ'])
    expect(splitKhmerSentences('')).toEqual([])
    expect(splitKhmerSentences('   \n  ')).toEqual([])
  })

  it('does not split words on spaces', () => {
    expect(splitKhmerSentences('ខ្ញុំ ស្រលាញ់ ភាសាខ្មែរ')).toEqual(['ខ្ញុំ ស្រលាញ់ ភាសាខ្មែរ'])
  })
})
