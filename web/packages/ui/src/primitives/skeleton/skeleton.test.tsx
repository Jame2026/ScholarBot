import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Skeleton } from './skeleton'
describe('Skeleton', () => {
  it('renders a single line by default and is hidden from assistive tech', () => {
    const { container } = render(<Skeleton />)
    const root = container.firstElementChild

    expect(root).toHaveAttribute('aria-hidden', 'true')
    expect(root?.children).toHaveLength(0)
  })

  it('renders multiple lines with a short last line', () => {
    const { container } = render(<Skeleton lines={3} />)
    const root = container.firstElementChild

    expect(root?.children).toHaveLength(3)
    expect((root?.lastElementChild as HTMLElement).className).toContain('w-2/3')
  })

  it('supports rect and circle variants', () => {
    const rect = render(<Skeleton variant="rect" />)
    expect(rect.container.firstElementChild?.className).toContain('h-24')
    rect.unmount()

    const circle = render(<Skeleton variant="circle" />)
    expect(circle.container.firstElementChild?.className).toContain('rounded-full')
  })
})
