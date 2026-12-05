import type { Meta, StoryObj } from '@storybook/react-vite'

import { Field } from './field'
import { Input } from '../input'
import { Select } from '../select'

const meta = {
  title: 'Primitives/Field',
  component: Field,
  parameters: { layout: 'centered' },
  args: {
    label: 'ថ្នាក់រៀន',
    name: 'grade',
    children: <Input placeholder="ជ្រើសរើសថ្នាក់" />,
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Field>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const WithDescription: Story = {
  args: { description: 'ជ្រើសរើសថ្នាក់របស់អ្នក ដើម្បីមើលមេរៀនត្រឹមត្រូវ' },
}

export const Required: Story = {
  args: { required: true, description: 'ត្រូវបំពេញ' },
}

export const WithError: Story = {
  args: { error: 'សូមជ្រើសរើសថ្នាក់មួយ' },
}

export const Disabled: Story = {
  args: { disabled: true, description: 'មិនអាចកែប្រែបានទេ' },
}

export const WithSelect: Story = {
  render: () => (
    <Field label="មុខវិជ្ជា" name="subject" description="ជ្រើសរើសមុខវិជ្ជាដែលអ្នកចង់រៀន">
      <Select
        placeholder="ជ្រើសរើសមុខវិជ្ជា"
        options={[
          { value: 'math', label: 'គណិតវិទ្យា' },
          { value: 'physics', label: 'រូបវិទ្យា' },
          { value: 'khmer', label: 'អក្សរសាស្ត្រខ្មែរ' },
        ]}
      />
    </Field>
  ),
}
