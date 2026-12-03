import { describe, expect, it } from 'vitest'

import { formatMoney, parseMoneyInput } from './money'

const NBSP = '\u00A0'

describe('formatMoney', () => {
  it('renders USD with exactly two decimals in English', () => {
    expect(formatMoney(123456, 'USD', 'en')).toBe('$1,234.56')
    expect(formatMoney(0, 'USD', 'en')).toBe('$0.00')
    expect(formatMoney(5, 'USD', 'en')).toBe('$0.05')
    expect(formatMoney(100, 'USD', 'en')).toBe('$1.00')
  })

  it('renders USD in the Khmer layout with a trailing symbol', () => {
    expect(formatMoney(123456, 'USD', 'km')).toBe('1,234.56$')
    expect(formatMoney(0, 'USD')).toBe('0.00$')
  })

  it('defaults to the Khmer locale', () => {
    expect(formatMoney(123456, 'USD')).toBe(formatMoney(123456, 'USD', 'km'))
  })

  it('renders KHR with zero decimals', () => {
    // KHR has no subunit, so minor units and riel are the same number.
    expect(formatMoney(1234, 'KHR', 'km')).toBe('1,234៛')
    expect(formatMoney(1234, 'KHR', 'en')).toBe(`KHR${NBSP}1,234`)
    expect(formatMoney(0, 'KHR', 'en')).toBe(`KHR${NBSP}0`)
    expect(formatMoney(1234567, 'KHR', 'km')).toBe('1,234,567៛')
  })

  it('renders negative amounts with the sign in the locale position', () => {
    expect(formatMoney(-123456, 'USD', 'en')).toBe('-$1,234.56')
    expect(formatMoney(-5, 'USD', 'en')).toBe('-$0.05')
    expect(formatMoney(-5, 'USD', 'km')).toBe('-0.05$')
    expect(formatMoney(-1234, 'KHR', 'km')).toBe('-1,234៛')
  })

  it('is exact for large bigint amounts (no float division)', () => {
    expect(formatMoney(12345678901234567890n, 'KHR', 'km')).toBe('12,345,678,901,234,567,890៛')
    expect(formatMoney(12345678901234567890n, 'KHR', 'en')).toBe(
      `KHR${NBSP}12,345,678,901,234,567,890`,
    )
    expect(formatMoney(9007199254740993n, 'USD', 'en')).toBe('$90,071,992,547,409.93')
  })

  it('renders every cent value without floating-point gaps', () => {
    for (let minor = 0; minor <= 100; minor += 1) {
      expect(formatMoney(minor, 'USD', 'en')).toBe(`$${(Math.floor(minor / 100)).toString()}.${String(minor % 100).padStart(2, '0')}`)
    }
  })
})

describe('parseMoneyInput', () => {
  it('parses plain and grouped amounts into minor units', () => {
    expect(parseMoneyInput('1234', 'USD')).toBe(123400)
    expect(parseMoneyInput('1,234.50', 'USD')).toBe(123450)
    expect(parseMoneyInput('$12.5', 'USD')).toBe(1250)
    expect(parseMoneyInput('0.01', 'USD')).toBe(1)
    expect(parseMoneyInput('.5', 'USD')).toBe(50)
    expect(parseMoneyInput('12.', 'USD')).toBe(1200)
  })

  it('parses Khmer digits and riel markers', () => {
    expect(parseMoneyInput('១២០០', 'KHR')).toBe(1200)
    expect(parseMoneyInput('1,200 ៛', 'KHR')).toBe(1200)
    expect(parseMoneyInput('1200 KHR', 'KHR')).toBe(1200)
  })

  it('rounds extra fractional digits half-up without float math', () => {
    expect(parseMoneyInput('1,234.567', 'USD')).toBe(123457)
    expect(parseMoneyInput('1.004', 'USD')).toBe(100)
    expect(parseMoneyInput('1.999', 'USD')).toBe(200)
    expect(parseMoneyInput('1234.6', 'KHR')).toBe(1235)
    expect(parseMoneyInput('1234.4', 'KHR')).toBe(1234)
  })

  it('handles signs', () => {
    expect(parseMoneyInput('-12.34', 'USD')).toBe(-1234)
    expect(parseMoneyInput('+12.34', 'USD')).toBe(1234)
    expect(parseMoneyInput('-0.50', 'USD')).toBe(-50)
  })

  it('returns null for invalid or unsafe input', () => {
    expect(parseMoneyInput('', 'USD')).toBeNull()
    expect(parseMoneyInput('   ', 'USD')).toBeNull()
    expect(parseMoneyInput('abc', 'USD')).toBeNull()
    expect(parseMoneyInput('1.2.3', 'USD')).toBeNull()
    expect(parseMoneyInput('.', 'USD')).toBeNull()
    expect(parseMoneyInput('-', 'USD')).toBeNull()
    expect(parseMoneyInput('9'.repeat(30), 'USD')).toBeNull()
  })

  it('round-trips with formatMoney for cent precision', () => {
    for (const minor of [0, 1, 99, 100, 123456, 999999]) {
      const formatted = formatMoney(minor, 'USD', 'en')
      const digits = formatted.replace(/[^0-9.]/g, '')
      expect(parseMoneyInput(digits, 'USD')).toBe(minor)
    }
  })
})
