import { describe, expect, it } from 'vitest'

import { cn } from './cn'
describe('cn', () => {
  it('joins conditional class names', () => {
    expect(cn('a', false && 'b', null, undefined, 'c')).toBe('a c')
  })

  it('resolves Tailwind conflicts with the last value winning', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4')
    expect(cn('text-sm text-foreground', 'text-lg')).toBe('text-foreground text-lg')
  })

  it('accepts arrays and object maps', () => {
    expect(cn(['a', 'b'], { c: true, d: false })).toBe('a b c')
  })

  it('returns an empty string for no input', () => {
    expect(cn()).toBe('')
  })
})
