import { describe, expect, it } from 'vitest'

import { formatDate, formatDateTime, formatNumber } from './format'

describe('formatNumber', () => {
  it('groups thousands for Khmer and English', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
    expect(formatNumber(1234567, 'km')).toBe('1,234,567')
    expect(formatNumber(1234567, 'en')).toBe('1,234,567')
  })

  it('formats zero and small values', () => {
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(7, 'en')).toBe('7')
  })

  it('formats bigint values without precision loss', () => {
    expect(formatNumber(9007199254740993n, 'en')).toBe('9,007,199,254,740,993')
  })

  it('returns an empty string for non-finite numbers', () => {
    expect(formatNumber(Number.NaN)).toBe('')
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('')
  })
})

describe('formatDate', () => {
  // 2025-01-15T10:30:00Z is 17:30 in Asia/Phnom_Penh (UTC+7).
  const input = new Date('2025-01-15T10:30:00Z')

  it('formats a Khmer date', () => {
    expect(formatDate(input, 'km')).toBe('15 មករា 2025')
  })

  it('formats an English date', () => {
    expect(formatDate(input, 'en')).toBe('Jan 15, 2025')
  })

  it('defaults to Khmer', () => {
    expect(formatDate(input)).toBe(formatDate(input, 'km'))
  })

  it('renders in Asia/Phnom_Penh rather than the host zone', () => {
    // 2025-01-15T18:00:00Z is already Jan 16 in Phnom Penh (00:00 local).
    expect(formatDate('2025-01-15T18:00:00Z', 'en')).toBe('Jan 16, 2025')
  })

  it('accepts string and number timestamps', () => {
    expect(formatDate('2025-01-15T10:30:00Z', 'en')).toBe('Jan 15, 2025')
    expect(formatDate(input.getTime(), 'en')).toBe('Jan 15, 2025')
  })

  it('returns an empty string for invalid input instead of throwing', () => {
    expect(formatDate('not-a-date')).toBe('')
    expect(formatDate(new Date('nope'))).toBe('')
  })
})

describe('formatDateTime', () => {
  const input = new Date('2025-01-15T10:30:00Z')

  it('formats date and 12-hour time in Phnom Penh', () => {
    expect(formatDateTime(input, 'en')).toBe('Jan 15, 2025, 5:30 PM')
    expect(formatDateTime(input, 'km')).toBe('15 មករា 2025, 5:30 PM')
  })

  it('defaults to Khmer', () => {
    expect(formatDateTime(input)).toBe(formatDateTime(input, 'km'))
  })

  it('rolls the date across the Phnom Penh midnight boundary', () => {
    // 18:00Z + 7h = 01:00 on Jan 16 in Phnom Penh.
    expect(formatDateTime('2025-01-15T18:00:00Z', 'en')).toBe('Jan 16, 2025, 1:00 AM')
  })

  it('returns an empty string for invalid input', () => {
    expect(formatDateTime('')).toBe('')
  })
})
