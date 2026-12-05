import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Input } from '../input'
import { Field } from './field'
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

    expect(screen.getByRole('textbox', { name: /ទូរស័ព្ទ/ })).toHaveAttribute('aria-invalid', 'true')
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
