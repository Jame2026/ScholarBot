import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

import { Field } from '../field'
import { Switch } from './switch'

const meta = {
  title: 'Primitives/Switch',
  component: Switch,
  parameters: { layout: 'centered' },
  args: { 'aria-label': 'អក្សរធំ' },
} satisfies Meta<typeof Switch>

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

export const WithLabel: Story = {
  render: () => (
    <Field label="អក្សរធំ" name="largeText" description="បង្កើនទំហំអក្សរ ដើម្បីអានងាយស្រួល">
      <Switch />
    </Field>
  ),
}

export const Preferences: Story = {
  render: function PreferenceSwitches() {
    const [largeText, setLargeText] = useState(true)
    const [reducedMotion, setReducedMotion] = useState(false)

    return (
      <div className="flex w-80 flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <span className="text-base">អក្សរធំ</span>
          <Switch checked={largeText} onCheckedChange={setLargeText} aria-label="អក្សរធំ" />
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-base">កាត់បន្ថយចលនា</span>
          <Switch
            checked={reducedMotion}
            onCheckedChange={setReducedMotion}
            aria-label="កាត់បន្ថយចលនា"
          />
        </div>
      </div>
    )
  },
}
