import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Switch } from './switch'
describe('Switch', () => {
  it('toggles on click and reports the state', async () => {
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="អក្សរធំ" onCheckedChange={onCheckedChange} />)

    await userEvent.click(screen.getByRole('switch', { name: 'អក្សរធំ' }))

    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('reflects the controlled state', () => {
    render(<Switch aria-label="ការជូនដំណឹង" checked onCheckedChange={() => {}} />)
    expect(screen.getByRole('switch', { name: 'ការជូនដំណឹង' })).toBeChecked()
  })

  it('is not interactive when disabled', async () => {
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="បិទ" disabled onCheckedChange={onCheckedChange} />)

    await userEvent.click(screen.getByRole('switch', { name: 'បិទ' }))
    expect(onCheckedChange).not.toHaveBeenCalled()
  })

  it('can be toggled with the keyboard', async () => {
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="ចលនា" onCheckedChange={onCheckedChange} />)

    await userEvent.tab()
    await userEvent.keyboard(' ')

    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })
})
