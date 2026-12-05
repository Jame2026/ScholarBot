import { describe, expect, it } from 'vitest'

import {
  khmerLongText,
  khmerNumberSentence,
  khmerNumerals,
  khmerShortLabel,
  khmerStackedDiacritics,
  khmerTextSamples,
  KHMER_DIGITS,
  toKhmerNumerals,
} from './khmer'

/** Khmer code point block. */
const KHMER_SCRIPT = /[\u1780-\u17FF\u19E0-\u19FF]/u
/** Khmer subscript consonants (the glyphs that stack under a base letter). */
const KHMER_SUBSCRIPT = /[\u17D2]/u
/** Khmer vowel signs that render above or below the base. */
const KHMER_VOWEL_SIGN = /[\u17B6-\u17D1]/u

describe('khmer fixtures', () => {
  it('ships the Khmer digits 0-3 in order', () => {
    expect(khmerNumerals).toBe('០១២៣')
    expect(KHMER_DIGITS).toHaveLength(10)
  })

  it('provides a long paragraph with no spaces, as Khmer is written', () => {
    expect(khmerLongText.length).toBeGreaterThan(100)
    expect(khmerLongText).toMatch(KHMER_SCRIPT)
    expect(khmerLongText).not.toContain(' ')
  })

  it('provides stacked subscripts and vowel signs that a fixed line-height would clip', () => {
    expect(khmerStackedDiacritics).toMatch(KHMER_SUBSCRIPT)
    expect(khmerStackedDiacritics).toMatch(KHMER_VOWEL_SIGN)
  })

  it('provides a short label for buttons and headings', () => {
    expect(khmerShortLabel).toBe('មេរៀន')
  })

  it('keeps every sample in Khmer script and non-empty', () => {
    for (const sample of khmerTextSamples) {
      expect(sample.trim().length).toBeGreaterThan(0)
      expect(sample).toMatch(KHMER_SCRIPT)
    }
  })

  it('mixes Khmer numerals into a sentence', () => {
    expect(khmerNumberSentence).toContain(khmerNumerals)
    expect(khmerNumberSentence).toMatch(KHMER_SCRIPT)
  })
})

describe('toKhmerNumerals', () => {
  it('converts ASCII digits to Khmer numerals', () => {
    expect(toKhmerNumerals(2025)).toBe('២០២៥')
    expect(toKhmerNumerals('45')).toBe('៤៥')
  })

  it('leaves non-digits untouched', () => {
    expect(toKhmerNumerals('ថ្នាក់ទី 12')).toBe('ថ្នាក់ទី ១២')
    expect(toKhmerNumerals('1,200 KHR')).toBe('១,២០០ KHR')
  })
})
