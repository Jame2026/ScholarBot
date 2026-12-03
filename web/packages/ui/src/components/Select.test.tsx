import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Select, type SelectOption } from './Select'

const OPTIONS: SelectOption[] = [
  { value: 'grade_10', label: 'ថ្នាក់ទី ១០' },
  { value: 'grade_11', label: 'ថ្នាក់ទី ១១' },
  { value: 'grade_12', label: 'ថ្នាក់ទី ១២' },
  { value: 'grade_old', label: 'ចាស់', disabled: true },
]

describe('Select', () => {
  it('renders the placeholder when nothing is selected', () => {
    render(<Select options={OPTIONS} placeholder="ជ្រើសរើសថ្នាក់" />)

    expect(screen.getByRole('combobox')).toHaveTextContent('ជ្រើសរើសថ្នាក់')
  })

  it('renders options when opened', async () => {
    render(<Select options={OPTIONS} placeholder="ជ្រើសរើសថ្នាក់" />)

    await userEvent.click(screen.getByRole('combobox'))

    const options = await screen.findAllByRole('option')
    expect(options).toHaveLength(OPTIONS.length)
    expect(screen.getByRole('option', { name: 'ថ្នាក់ទី ១២' })).toBeInTheDocument()
  })

  it('marks disabled options as disabled', async () => {
    render(<Select options={OPTIONS} placeholder="ជ្រើសរើស" />)

    await userEvent.click(screen.getByRole('combobox'))

    const disabled = await screen.findByRole('option', { name: 'ចាស់' })
    expect(disabled).toHaveAttribute('aria-disabled', 'true')
  })

  it('emits the selected value', async () => {
    const onValueChange = vi.fn()
    render(
      <Select options={OPTIONS} placeholder="ជ្រើសរើស" onValueChange={onValueChange} />,
    )

    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: 'ថ្នាក់ទី ១១' }))

    await waitFor(() => {
      expect(onValueChange).toHaveBeenCalledWith('grade_11')
    })
  })

  it('shows the controlled value label', () => {
    render(<Select options={OPTIONS} value="grade_12" placeholder="ជ្រើសរើស" />)

    expect(screen.getByRole('combobox')).toHaveTextContent('ថ្នាក់ទី ១២')
  })

  it('is not interactive when disabled', async () => {
    render(<Select options={OPTIONS} placeholder="ជ្រើសរើស" disabled />)

    const trigger = screen.getByRole('combobox')
    expect(trigger).toHaveAttribute('data-disabled')

    await userEvent.click(trigger)
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
  })

  it('marks the trigger invalid for assistive tech', () => {
    render(<Select options={OPTIONS} placeholder="ជ្រើសរើស" invalid />)
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-invalid', 'true')
  })
})
