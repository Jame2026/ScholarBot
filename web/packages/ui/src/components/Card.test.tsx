import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { cn } from '../lib/cn'
import { Badge } from './Badge'
import { Card } from './Card'
import { EmptyState } from './EmptyState'
import { Skeleton } from './Skeleton'
import { Spinner } from './Spinner'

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

describe('Card', () => {
  it('renders a title, description, body, and footer', () => {
    render(
      <Card title="មេរៀនថ្មី" description="ចាប់ផ្តើមអាន" footer={<button type="button">បន្ត</button>}>
        <p>ខ្លឹមសារ</p>
      </Card>,
    )

    expect(screen.getByRole('heading', { name: 'មេរៀនថ្មី' })).toBeInTheDocument()
    expect(screen.getByText('ចាប់ផ្តើមអាន')).toBeInTheDocument()
    expect(screen.getByText('ខ្លឹមសារ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'បន្ត' })).toBeInTheDocument()
  })

  it('renders with no optional props', () => {
    render(<Card>ខ្លឹមសារ</Card>)
    expect(screen.getByText('ខ្លឹមសារ')).toBeInTheDocument()
  })

  it('supports a flush layout without body padding', () => {
    const { container } = render(<Card flush>{<p>តារាង</p>}</Card>)
    expect(container.firstElementChild?.className).toContain('overflow-hidden')
  })
})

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

describe('EmptyState', () => {
  it('renders title, description, and action', () => {
    render(
      <EmptyState
        title="មិនមានមេរៀនទេ"
        description="ជ្រើសរើសមុខវិជ្ជាផ្សេង"
        action={<button type="button">មើលទាំងអស់</button>}
      />,
    )

    expect(screen.getByText('មិនមានមេរៀនទេ')).toBeInTheDocument()
    expect(screen.getByText('ជ្រើសរើសមុខវិជ្ជាផ្សេង')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'មើលទាំងអស់' })).toBeInTheDocument()
  })

  it('announces itself as a status region', () => {
    render(<EmptyState title="ទទេ" />)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})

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

describe('Spinner', () => {
  it('announces a label as a status region', () => {
    render(<Spinner label="កំពុងផ្ទុក" />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getByText('កំពុងផ្ទុក')).toBeInTheDocument()
  })

  it('is decorative when the label is empty', () => {
    const { container } = render(<Spinner label="" />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
  })
})
