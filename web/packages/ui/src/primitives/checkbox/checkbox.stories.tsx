import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

import { Checkbox } from './checkbox'
import { Field } from '../field'

const meta = {
  title: 'Primitives/Checkbox',
  component: Checkbox,
  parameters: { layout: 'centered' },
  args: { 'aria-label': 'ខ្ញុំយល់ព្រមនឹងលក្ខខណ្ឌ' },
} satisfies Meta<typeof Checkbox>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Checked: Story = {
  args: { checked: true, onCheckedChange: () => {} },
}

export const Disabled: Story = {
  args: { disabled: true },
}

export const DisabledChecked: Story = {
  args: { disabled: true, checked: true, onCheckedChange: () => {} },
}

export const Indeterminate: Story = {
  args: { indeterminate: true },
}

export const WithLabel: Story = {
  render: () => (
    <Field label="ខ្ញុំយល់ព្រមនឹងលក្ខខណ្ឌប្រើប្រាស់" name="terms">
      <Checkbox />
    </Field>
  ),
}

export const Interactive: Story = {
  render: function InteractiveCheckbox() {
    const [checked, setChecked] = useState(false)
    return (
      <Field
        label={checked ? 'បានយល់ព្រម' : 'មិនទាន់យល់ព្រម'}
        name="agree"
        description="សូមអានលក្ខខណ្ឌមុនពេលយល់ព្រម"
      >
        <Checkbox checked={checked} onCheckedChange={setChecked} />
      </Field>
    )
  },
}
