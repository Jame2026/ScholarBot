import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Checkbox } from './checkbox'
import { Field } from '../field'
describe('Checkbox', () => {
  it('toggles and reports the new state', async () => {
    const onCheckedChange = vi.fn()
    render(<Checkbox aria-label="យល់ព្រម" onCheckedChange={onCheckedChange} />)

    await userEvent.click(screen.getByRole('checkbox', { name: 'យល់ព្រម' }))

    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('reflects the controlled checked state', () => {
    render(<Checkbox aria-label="ជ្រើស" checked onCheckedChange={() => {}} />)
    expect(screen.getByRole('checkbox', { name: 'ជ្រើស' })).toBeChecked()
  })

  it('cannot be toggled when disabled', async () => {
    const onCheckedChange = vi.fn()
    render(<Checkbox aria-label="បិទ" disabled onCheckedChange={onCheckedChange} />)

    const checkbox = screen.getByRole('checkbox', { name: 'បិទ' })
    // Base UI renders a custom control, so it exposes `aria-disabled` plus
    // `data-disabled` rather than the native `disabled` attribute.
    expect(checkbox).toHaveAttribute('aria-disabled', 'true')
    expect(checkbox).toHaveAttribute('data-disabled')

    await userEvent.click(checkbox)
    expect(onCheckedChange).not.toHaveBeenCalled()
  })

  it('exposes the indeterminate state', () => {
    render(<Checkbox aria-label="ខ្លះ" indeterminate />)
    expect(screen.getByRole('checkbox', { name: 'ខ្លះ' })).toHaveAttribute('aria-checked', 'mixed')
  })

  it('works inside a Field label', async () => {
    render(
      <Field label="ខ្ញុំយល់ព្រម" name="agree">
        <Checkbox />
      </Field>,
    )

    await userEvent.click(screen.getByRole('checkbox', { name: /ខ្ញុំយល់ព្រម/ }))
    expect(screen.getByRole('checkbox', { name: /ខ្ញុំយល់ព្រម/ })).toBeChecked()
  })
})
