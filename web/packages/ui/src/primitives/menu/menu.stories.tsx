import type { Meta, StoryObj } from '@storybook/react-vite'

import { Menu } from './menu'

const ITEMS = [{ label: 'កែប្រែគណនី' }, { label: 'ចម្លងតំណ' }, { label: 'លុបមេរៀន', disabled: true }]

const meta = {
  title: 'Primitives/Menu',
  component: Menu,
  parameters: { layout: 'centered' },
  args: {
    trigger: <button type="button">ជម្រើស</button>,
    items: ITEMS,
  },
} satisfies Meta<typeof Menu>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const AlignEnd: Story = {
  args: { align: 'end' },
}

export const IconTrigger: Story = {
  args: {
    trigger: (
      <button type="button" aria-label="សកម្មភាព">
        ⋮
      </button>
    ),
    triggerLabel: 'សកម្មភាព',
  },
}

export const KhmerItems: Story = {
  args: {
    trigger: <button type="button">សកម្មភាព</button>,
    items: [{ label: 'មើលព័ត៌មានសិស្ស' }, { label: 'បញ្ជូនសាររំលឹក' }, { label: 'បិទគណនី' }],
  },
}
