import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Input } from './input'
describe('Input', () => {
  it('accepts typed Khmer text', async () => {
    render(<Input aria-label="សំណួរ" />)

    const input = screen.getByRole('textbox', { name: 'សំណួរ' })
    await userEvent.type(input, 'សួស្តី')

    expect(input).toHaveValue('សួស្តី')
  })

  it('shows the disabled state', () => {
    render(<Input aria-label="បិទ" disabled />)
    expect(screen.getByRole('textbox', { name: 'បិទ' })).toBeDisabled()
  })

  it('marks invalid input for assistive tech', () => {
    render(<Input aria-label="ត្រូវបំពេញ" invalid />)
    expect(screen.getByRole('textbox', { name: 'ត្រូវបំពេញ' })).toHaveAttribute('aria-invalid', 'true')
  })

  it('renders start and end adornments', () => {
    render(<Input aria-label="ចំនួន" startIcon={<span>$</span>} endIcon={<span>USD</span>} />)

    expect(screen.getByText('$')).toBeInTheDocument()
    expect(screen.getByText('USD')).toBeInTheDocument()
  })
})
