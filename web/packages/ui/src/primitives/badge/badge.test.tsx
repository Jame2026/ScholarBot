import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Badge } from './badge'
describe('Badge', () => {
  it('renders its label', () => {
    render(<Badge>សកម្ម</Badge>)
    expect(screen.getByText('សកម្ម')).toBeInTheDocument()
  })

  it('applies each variant tone', () => {
    const cases = [
      ['success', 'bg-success-500/15'],
      ['danger', 'bg-danger-500/15'],
      ['warning', 'bg-warning-500/20'],
      ['info', 'bg-info-500/15'],
      ['neutral', 'bg-surface-muted'],
      ['primary', 'bg-brand-100'],
    ] as const

    for (const [variant, expected] of cases) {
      const { container, unmount } = render(<Badge variant={variant}>{variant}</Badge>)
      expect(container.firstElementChild?.className).toContain(expected)
      unmount()
    }
  })

  it('does not uppercase Khmer labels', () => {
    const { container } = render(<Badge>សកម្ម</Badge>)
    expect(container.firstElementChild?.className).not.toContain('uppercase')
  })
})
