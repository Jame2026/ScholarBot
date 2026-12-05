import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { IconButton } from './icon-button'

describe('IconButton', () => {
  it('exposes the required accessible label', () => {
    render(<IconButton label="បិទ">×</IconButton>)

    expect(screen.getByRole('button', { name: 'បិទ' })).toBeInTheDocument()
  })

  it('calls onClick when pressed', async () => {
    const onClick = vi.fn()
    render(
      <IconButton label="កែ" onClick={onClick}>
        ✎
      </IconButton>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'កែ' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('is disabled and does not fire when disabled', async () => {
    const onClick = vi.fn()
    render(
      <IconButton label="បិទ" disabled onClick={onClick}>
        ×
      </IconButton>,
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
      <IconButton label="កំពុងផ្ទុក" loading onClick={onClick}>
        ×
      </IconButton>,
    )

    const button = screen.getByRole('button', { name: 'កំពុងផ្ទុក' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')

    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('applies variant and size classes', () => {
    render(
      <IconButton label="លុប" variant="danger" size="lg">
        ×
      </IconButton>,
    )

    const className = screen.getByRole('button', { name: 'លុប' }).className
    expect(className).toContain('text-danger-600')
    expect(className).toContain('size-13')
  })
})
