import { describe, expect, it } from 'vitest'

import enAdmin from './messages/en/admin.json'
import enBilling from './messages/en/billing.json'
import enCheckout from './messages/en/checkout.json'
import enCommon from './messages/en/common.json'
import enErrors from './messages/en/errors.json'
import enLessons from './messages/en/lessons.json'
import enTutor from './messages/en/tutor.json'
import kmAdmin from './messages/km/admin.json'
import kmBilling from './messages/km/billing.json'
import kmCheckout from './messages/km/checkout.json'
import kmCommon from './messages/km/common.json'
import kmErrors from './messages/km/errors.json'
import kmLessons from './messages/km/lessons.json'
import kmTutor from './messages/km/tutor.json'
import { catalogs, deepMergeMessages, getMessages } from './messages'

/** Flatten a nested object into `path -> value` pairs. */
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

describe('deepMergeMessages', () => {
  it('merges nested branches instead of replacing them', () => {
    const merged = deepMergeMessages(
      { lessons: { title: 'មេរៀន', reader: { title: 'អានមេរៀន' } } },
      { lessons: { reader: { next: 'បន្ទាប់' } } },
    )

    expect(merged).toEqual({
      lessons: { title: 'មេរៀន', reader: { title: 'អានមេរៀន', next: 'បន្ទាប់' } },
    })
  })

  it('lets a later source win for a leaf value', () => {
    const merged = deepMergeMessages({ common: { save: 'រក្សាទុក' } }, { common: { save: 'Save' } })
    expect(merged).toEqual({ common: { save: 'Save' } })
  })

  it('replaces arrays rather than merging them index by index', () => {
    const merged = deepMergeMessages({ tips: ['a', 'b'] }, { tips: ['c'] })
    expect(merged.tips).toEqual(['c'])
  })

  it('does not mutate the source objects', () => {
    const source = { common: { save: 'រក្សាទុក' } }
    deepMergeMessages({}, source)

    expect(source.common.save).toBe('រក្សាទុក')
  })
})

describe('split catalogs', () => {
  const COMMON_SECTIONS = ['common', 'nav', 'auth', 'profile', 'marketing', 'legal', 'miniapp']

  it('merges back to a catalog with exactly the same top-level sections as before', () => {
    expect(Object.keys(catalogs.km)).toEqual([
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
    ])
    expect(Object.keys(catalogs.en)).toEqual(Object.keys(catalogs.km))
  })

  it('contributes every cross-cutting section from common.json', () => {
    for (const section of COMMON_SECTIONS) {
      expect(kmCommon).toHaveProperty(section)
      expect(enCommon).toHaveProperty(section)
    }
  })

  it('maps each feature file onto its catalog section', () => {
    expect(catalogs.km.lessons).toEqual(kmLessons)
    expect(catalogs.km.tutor).toEqual(kmTutor)
    // The `billing` file owns the `subscription` section, as in the contract.
    expect(catalogs.km.subscription).toEqual(kmBilling)
    expect(catalogs.km.checkout).toEqual(kmCheckout)
    expect(catalogs.km.admin).toEqual(kmAdmin)
    expect(catalogs.km.errors).toEqual(kmErrors)

    expect(catalogs.en.lessons).toEqual(enLessons)
    expect(catalogs.en.tutor).toEqual(enTutor)
    expect(catalogs.en.subscription).toEqual(enBilling)
    expect(catalogs.en.checkout).toEqual(enCheckout)
    expect(catalogs.en.admin).toEqual(enAdmin)
    expect(catalogs.en.errors).toEqual(enErrors)
  })

  it('has the same merged key paths as the sum of the seven files per locale', () => {
    for (const [locale, files] of [
      [
        'km',
        {
          ...kmCommon,
          lessons: kmLessons,
          tutor: kmTutor,
          subscription: kmBilling,
          checkout: kmCheckout,
          admin: kmAdmin,
          errors: kmErrors,
        },
      ],
      [
        'en',
        {
          ...enCommon,
          lessons: enLessons,
          tutor: enTutor,
          subscription: enBilling,
          checkout: enCheckout,
          admin: enAdmin,
          errors: enErrors,
        },
      ],
    ] as const) {
      const merged = flatten(catalogs[locale] as unknown as Record<string, unknown>)
      const parts = flatten(files as unknown as Record<string, unknown>)

      expect(Object.keys(merged).sort(), `${locale} key paths drift`).toEqual(
        Object.keys(parts).sort(),
      )
      expect(merged, `${locale} values drift`).toEqual(parts)
    }
  })

  it('returns the merged catalog from getMessages', () => {
    expect(getMessages('km')).toBe(catalogs.km)
    expect(getMessages('en').lessons.title).toBe('Lessons')
  })
})
