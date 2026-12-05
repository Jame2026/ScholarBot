import type { Meta, StoryObj } from '@storybook/react-vite'

import { Field } from '../field'
import { Select, type SelectOption } from './select'

const GRADES: SelectOption[] = [
  { value: 'grade_10', label: 'ថ្នាក់ទី ១០' },
  { value: 'grade_11', label: 'ថ្នាក់ទី ១១' },
  { value: 'grade_12', label: 'ថ្នាក់ទី ១២' },
]

const meta = {
  title: 'Primitives/Select',
  component: Select,
  parameters: { layout: 'centered' },
  args: { options: GRADES, placeholder: 'ជ្រើសរើសថ្នាក់' },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Select>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const WithValue: Story = {
  args: { value: 'grade_12' },
}

export const Disabled: Story = {
  args: { disabled: true },
}

export const Invalid: Story = {
  args: { invalid: true },
}

export const WithDisabledOption: Story = {
  args: {
    options: [...GRADES, { value: 'grade_old', label: 'ថ្នាក់ចាស់ (មិនអាចប្រើ)', disabled: true }],
  },
}

export const InsideField: Story = {
  render: () => (
    <Field label="ថ្នាក់រៀន" name="grade" description="ជ្រើសរើសថ្នាក់របស់អ្នក">
      <Select options={GRADES} placeholder="ជ្រើសរើសថ្នាក់" />
    </Field>
  ),
}

export const InsideFieldWithError: Story = {
  render: () => (
    <Field label="ថ្នាក់រៀន" name="grade" error="សូមជ្រើសរើសថ្នាក់មួយ">
      <Select options={GRADES} placeholder="ជ្រើសរើសថ្នាក់" invalid />
    </Field>
  ),
}
