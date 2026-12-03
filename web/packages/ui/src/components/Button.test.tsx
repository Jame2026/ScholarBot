import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Button } from './Button'

describe('Button', () => {
  it('renders its label and is a native button', () => {
    render(<Button>ចាប់ផ្តើម</Button>)
    const button = screen.getByRole('button', { name: 'ចាប់ផ្តើម' })

    expect(button).toBeInTheDocument()
    expect(button.tagName).toBe('BUTTON')
    expect(button).toHaveAttribute('type', 'button')
  })

  it('calls onClick when pressed', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>រក្សាទុក</Button>)

    await userEvent.click(screen.getByRole('button', { name: 'រក្សាទុក' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('is disabled and does not fire when disabled', async () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        បិទ
      </Button>,
    )

    const button = screen.getByRole('button', { name: 'បិទ' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('data-disabled')

    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('blocks interaction and announces busy while loading', async () => {
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        កំពុងរក្សាទុក
      </Button>,
    )

    const button = screen.getByRole('button', { name: 'កំពុងរក្សាទុក' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveAttribute('data-disabled')

    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('keeps its label in the DOM while loading so the width is stable', () => {
    render(<Button loading>ផ្ញើ</Button>)
    // The visible label is hidden with CSS, not unmounted.
    expect(screen.getByText('ផ្ញើ')).toBeInTheDocument()
  })

  it('applies variant and size classes', () => {
    render(
      <Button variant="danger" size="lg">
        លុប
      </Button>,
    )

    const button = screen.getByRole('button', { name: 'លុប' })
    expect(button.className).toContain('bg-danger-600')
    expect(button.className).toContain('min-h-13')
  })

  it('meets the 44px touch target at the default size', () => {
    render(<Button>ធម្មតា</Button>)
    expect(screen.getByRole('button', { name: 'ធម្មតា' }).className).toContain('min-h-11')
  })

  it('stretches full width when asked', () => {
    render(<Button fullWidth>ពេញ</Button>)
    expect(screen.getByRole('button', { name: 'ពេញ' }).className).toContain('w-full')
  })

  it('merges a caller className over defaults', () => {
    render(<Button className="px-8">កែ</Button>)
    const className = screen.getByRole('button', { name: 'កែ' }).className

    // tailwind-merge keeps only the caller's padding, not both.
    expect(className).toContain('px-8')
    expect(className).not.toContain('px-4')
  })

  it('renders as a different element via the render prop', () => {
    render(
      <Button render={<a href="/lessons" />} nativeButton={false}>
        មេរៀន
      </Button>,
    )

    const link = screen.getByRole('link', { name: 'មេរៀន' })
    expect(link).toHaveAttribute('href', '/lessons')
  })
})
