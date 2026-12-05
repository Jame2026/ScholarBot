import { describe, expect, it } from 'vitest'

import { isLocale, localeNames, locales, resolveLocale } from './locales'
import { catalogs, getMessage, getMessages, interpolate, type MessageKey } from './messages'

/** Flatten a nested catalog into `path -> value` pairs. */
function flatten(node: Record<string, unknown>, prefix = '', out: Record<string, string> = {}) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix.length > 0 ? `${prefix}.${key}` : key
    if (value !== null && typeof value === 'object') {
      flatten(value as Record<string, unknown>, path, out)
    } else {
      out[path] = String(value)
    }
  }
  return out
}

const kmFlat = flatten(catalogs.km as unknown as Record<string, unknown>)
const enFlat = flatten(catalogs.en as unknown as Record<string, unknown>)

const REQUIRED_TOP_LEVEL = [
  'common',
  'nav',
  'auth',
  'lessons',
  'tutor',
  'subscription',
  'checkout',
  'profile',
  'marketing',
  'legal',
  'errors',
  'miniapp',
  'admin',
] as const

describe('locales', () => {
  it('exposes km as the default and en as secondary', () => {
    expect(locales).toEqual(['km', 'en'])
  })

  it('names each locale in its own language', () => {
    expect(localeNames.km).toBe('ខ្មែរ')
    expect(localeNames.en).toBe('English')
  })
})

describe('isLocale', () => {
  it('accepts supported locales', () => {
    expect(isLocale('km')).toBe(true)
    expect(isLocale('en')).toBe(true)
  })

  it('rejects unsupported or malformed values', () => {
    for (const value of ['fr', 'KM', 'km-KH', '', 'kh', null, undefined, 0, {}, []]) {
      expect(isLocale(value)).toBe(false)
    }
  })

  it('narrows the type for a URL segment', () => {
    const segment: unknown = 'km'
    if (!isLocale(segment)) throw new Error('expected a locale')
    // Compiles because isLocale narrowed `segment` to Locale.
    expect(getMessages(segment).common.appName).toBe('ScholarBot')
  })
})

describe('resolveLocale', () => {
  it('resolves Accept-Language style candidates', () => {
    expect(resolveLocale(['km-KH', 'en-US'])).toBe('km')
    expect(resolveLocale(['en-US', 'km-KH'])).toBe('en')
  })

  it('accepts the legacy `kh` tag for Khmer', () => {
    expect(resolveLocale(['kh'])).toBe('km')
  })

  it('falls back to the default locale', () => {
    expect(resolveLocale(['fr-FR'])).toBe('km')
    expect(resolveLocale([])).toBe('km')
  })
})

describe('catalogs', () => {
  it('has identical key sets in km and en (deep key diff)', () => {
    const kmKeys = Object.keys(kmFlat).sort()
    const enKeys = Object.keys(enFlat).sort()

    const onlyKm = kmKeys.filter((key) => !(key in enFlat))
    const onlyEn = enKeys.filter((key) => !(key in kmFlat))

    expect(onlyKm).toEqual([])
    expect(onlyEn).toEqual([])
    expect(kmKeys).toEqual(enKeys)
  })

  it('covers every product area in both locales', () => {
    for (const section of REQUIRED_TOP_LEVEL) {
      expect(catalogs.km).toHaveProperty(section)
      expect(catalogs.en).toHaveProperty(section)
    }
  })

  it('has no empty values in either catalog', () => {
    for (const flat of [kmFlat, enFlat]) {
      for (const [key, value] of Object.entries(flat)) {
        expect(value.trim(), `${key} must not be blank`).not.toBe('')
      }
    }
  })

  it('uses real Khmer script for at least 80% of km values', () => {
    const khmer = /[\u1780-\u17FF\u19E0-\u19FF]/u
    const values = Object.values(kmFlat)
    const withKhmer = values.filter((value) => khmer.test(value)).length

    expect(withKhmer / values.length).toBeGreaterThanOrEqual(0.8)
  })

  it('keeps interpolated placeholders in sync between locales', () => {
    const placeholders = (value: string) =>
      [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()

    for (const [key, kmValue] of Object.entries(kmFlat)) {
      expect(placeholders(enFlat[key] ?? ''), `${key} placeholders drift`).toEqual(
        placeholders(kmValue),
      )
    }
  })

  it('never contains letter-spacing or uppercase styling for Khmer copy', () => {
    // Khmer text is not casing-aware; an uppercase Latin transform on a Khmer
    // label renders inconsistently across devices (FRONTEND_ARCHITECTURE §7).
    for (const [key, value] of Object.entries(kmFlat)) {
      expect(value, `${key} should not carry styling tokens`).not.toMatch(
        /letter-spacing|uppercase/i,
      )
    }
  })
})

describe('getMessages', () => {
  it('returns the catalog for a locale', () => {
    expect(getMessages('km').lessons.title).toBe('មេរៀន')
    expect(getMessages('en').lessons.title).toBe('Lessons')
  })

  it('defaults to Khmer', () => {
    expect(getMessages()).toBe(catalogs.km)
  })

  it('falls back to Khmer for a locale outside the union at runtime', () => {
    // Simulates a stale cookie value bypassing the type system.
    const stale = 'fr' as unknown as 'km'
    expect(getMessages(stale)).toBe(catalogs.km)
  })
})

describe('getMessage', () => {
  it('resolves a nested dot-path key', () => {
    expect(getMessage(catalogs.km, 'lessons.reader.title')).toBe('អានមេរៀន')
    expect(getMessage(catalogs.en, 'lessons.reader.title')).toBe('Read lesson')
  })

  it('resolves admin keys', () => {
    expect(getMessage(catalogs.en, 'admin.users.title')).toBe('Users')
    expect(getMessage(catalogs.km, 'admin.users.title')).toBe('អ្នកប្រើប្រាស់')
  })

  it('returns the key itself when the path is missing', () => {
    const missing = 'does.not.exist' as MessageKey
    expect(getMessage(catalogs.km, missing)).toBe('does.not.exist')
  })

  it('returns the key when the path targets a branch, not a leaf', () => {
    const branch = 'lessons.reader' as MessageKey
    expect(getMessage(catalogs.km, branch)).toBe('lessons.reader')
  })
})

describe('interpolate', () => {
  it('replaces named placeholders', () => {
    expect(interpolate('មេរៀនទី {number}', { number: 3 })).toBe('មេរៀនទី 3')
    expect(interpolate('{count} sources', { count: 2 })).toBe('2 sources')
  })

  it('leaves unknown placeholders untouched', () => {
    expect(interpolate('Hello {name}', {})).toBe('Hello {name}')
  })

  it('replaces repeated placeholders', () => {
    expect(interpolate('{a} and {a}', { a: 'x' })).toBe('x and x')
  })

  it('works on real catalog values', () => {
    const template = getMessage(catalogs.km, 'checkout.durationDays')
    expect(interpolate(template, { days: 30 })).toBe('30 ថ្ងៃ')
  })
})
