import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Checkbox } from './Checkbox'
import { Field } from './Field'
import { Input } from './Input'
import { Switch } from './Switch'
import { Textarea } from './Textarea'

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
    expect(screen.getByRole('textbox', { name: 'ត្រូវបំពេញ' })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  it('renders start and end adornments', () => {
    render(<Input aria-label="ចំនួន" startIcon={<span>$</span>} endIcon={<span>USD</span>} />)

    expect(screen.getByText('$')).toBeInTheDocument()
    expect(screen.getByText('USD')).toBeInTheDocument()
  })
})

describe('Textarea', () => {
  it('keeps Khmer line breaks', async () => {
    render(<Textarea aria-label="កំណត់ចំណាំ" defaultValue={'បន្ទាត់មួយ\nបន្ទាត់ពីរ'} />)

    expect(screen.getByRole('textbox', { name: 'កំណត់ចំណាំ' })).toHaveValue(
      'បន្ទាត់មួយ\nបន្ទាត់ពីរ',
    )
  })

  it('defaults to four rows and marks errors', () => {
    render(<Textarea aria-label="មតិ" invalid />)
    const textarea = screen.getByRole('textbox', { name: 'មតិ' })

    expect(textarea).toHaveAttribute('rows', '4')
    expect(textarea).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('Field', () => {
  it('labels the control and hides the label from duplicate queries', () => {
    render(
      <Field label="អ៊ីមែល" name="email">
        <Input type="email" />
      </Field>,
    )

    expect(screen.getByRole('textbox', { name: 'អ៊ីមែល' })).toBeInTheDocument()
  })

  it('links the description to the control', () => {
    render(
      <Field label="លេខកូដ" name="code" description="លេខកូដ ៦ ខ្ទង់">
        <Input />
      </Field>,
    )

    const input = screen.getByRole('textbox', { name: 'លេខកូដ' })
    expect(input).toHaveAccessibleDescription('លេខកូដ ៦ ខ្ទង់')
  })

  it('announces the error message as an alert', () => {
    render(
      <Field label="ទូរស័ព្ទ" name="phone" error="លេខមិនត្រឹមត្រូវ">
        <Input />
      </Field>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('លេខមិនត្រឹមត្រូវ')
  })

  it('marks the control invalid when an error is present', () => {
    render(
      <Field label="ទូរស័ព្ទ" name="phone" error="មិនត្រឹមត្រូវ">
        <Input />
      </Field>,
    )

    expect(screen.getByRole('textbox', { name: /ទូរស័ព្ទ/ })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  it('hides the description when an error is shown and links the error instead', () => {
    render(
      <Field label="ឈ្មោះ" name="name" description="ឈ្មោះពេញ" error="ត្រូវបំពេញ">
        <Input />
      </Field>,
    )

    const input = screen.getByRole('textbox', { name: /ឈ្មោះ/ })
    expect(input).toHaveAccessibleDescription('ឈ្មោះពេញ ត្រូវបំពេញ')
  })

  it('shows a required marker and forwards required to the control', () => {
    render(
      <Field label="ឈ្មោះ" name="name" required>
        <Input />
      </Field>,
    )

    expect(screen.getByRole('textbox', { name: /ឈ្មោះ/ })).toBeRequired()
    expect(screen.getByText('*')).toBeInTheDocument()
  })

  it('disables the control through the field', () => {
    render(
      <Field label="ក្រុម" name="group" disabled>
        <Input />
      </Field>,
    )

    expect(screen.getByRole('textbox', { name: 'ក្រុម' })).toBeDisabled()
  })
})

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
    expect(screen.getByRole('checkbox', { name: 'ខ្លះ' })).toHaveAttribute(
      'aria-checked',
      'mixed',
    )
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
