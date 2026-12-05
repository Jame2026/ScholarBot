import { describe, expect, it } from 'vitest'

import { defaultLocale, isLocale, localeNames, locales, resolveLocale } from './locales'

describe('locales', () => {
  it('lists km first so it is the default', () => {
    expect(locales).toEqual(['km', 'en'])
    expect(locales[0]).toBe(defaultLocale)
  })

  it('defaults to Khmer', () => {
    expect(defaultLocale).toBe('km')
  })

  it('has an endonym for every locale', () => {
    for (const locale of locales) {
      expect(localeNames[locale].length).toBeGreaterThan(0)
    }
    expect(localeNames.km).toBe('ខ្មែរ')
  })
})

describe('isLocale', () => {
  it('accepts every supported locale', () => {
    for (const locale of locales) expect(isLocale(locale)).toBe(true)
  })

  it('rejects values that are not supported locales', () => {
    const invalid: unknown[] = [
      'fr',
      'KM',
      'km-KH',
      'kh',
      '',
      'english',
      null,
      undefined,
      42,
      {},
      [],
      true,
    ]
    for (const value of invalid) expect(isLocale(value)).toBe(false)
  })

  it('narrows unknown input for catalog lookup', () => {
    const fromUrl: unknown = 'en'
    if (isLocale(fromUrl)) {
      expect(fromUrl).toBe('en')
    } else {
      throw new Error('expected en to be a locale')
    }
  })
})

describe('resolveLocale', () => {
  it('prefers the first matching candidate', () => {
    expect(resolveLocale(['en-GB', 'km-KH'])).toBe('en')
    expect(resolveLocale(['km-KH', 'en-GB'])).toBe('km')
  })

  it('matches on the language subtag', () => {
    expect(resolveLocale(['km'])).toBe('km')
    expect(resolveLocale(['en-US'])).toBe('en')
    expect(resolveLocale(['EN'])).toBe('en')
  })

  it('treats the legacy kh tag as Khmer', () => {
    expect(resolveLocale(['kh'])).toBe('km')
    expect(resolveLocale(['KH-kh'])).toBe('km')
  })

  it('falls back to the default when nothing matches', () => {
    expect(resolveLocale(['fr', 'de', 'th'])).toBe('km')
    expect(resolveLocale([])).toBe('km')
  })
})
