import type { Meta, StoryObj } from '@storybook/react-vite'

import { Field } from '../field'
import { Input } from './input'

const meta = {
  title: 'Primitives/Input',
  component: Input,
  parameters: { layout: 'centered' },
  args: { placeholder: 'វាយសំណួររបស់អ្នកនៅទីនេះ...' },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Input>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const WithValue: Story = {
  args: { defaultValue: 'សមីការដឺក្រេទីពីរ' },
}

export const Disabled: Story = {
  args: { disabled: true, defaultValue: 'មិនអាចកែប្រែ' },
}

export const Invalid: Story = {
  args: { invalid: true, defaultValue: 'លេខមិនត្រឹមត្រូវ' },
}

export const WithAdornments: Story = {
  args: { startIcon: <span>$</span>, endIcon: <span>USD</span>, placeholder: '0.00' },
}

export const InsideField: Story = {
  render: () => (
    <Field label="សំណួររបស់អ្នក" name="question" description="សួរអំពីមេរៀនណាមួយ">
      <Input placeholder="ឧទាហរណ៍៖ តើអ្វីជាសមីការដឺក្រេទីពីរ?" />
    </Field>
  ),
}

export const InsideFieldWithError: Story = {
  render: () => (
    <Field label="សំណួររបស់អ្នក" name="question" error="សូមវាយសំណួរមុនពេលផ្ញើ">
      <Input defaultValue="" />
    </Field>
  ),
}
