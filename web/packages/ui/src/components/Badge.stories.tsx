import type { Meta, StoryObj } from '@storybook/react-vite'

import { Badge } from './Badge'

const meta = {
  title: 'Components/Badge',
  component: Badge,
  parameters: { layout: 'centered' },
  args: { children: 'សកម្ម' },
} satisfies Meta<typeof Badge>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="primary">ថ្មី</Badge>
      <Badge variant="neutral">ធម្មតា</Badge>
      <Badge variant="success">សកម្ម</Badge>
      <Badge variant="warning">រង់ចាំ</Badge>
      <Badge variant="danger">បរាជ័យ</Badge>
      <Badge variant="info">ព័ត៌មាន</Badge>
    </div>
  ),
}

export const Statuses: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="success">បានបង់ប្រាក់</Badge>
      <Badge variant="warning">រង់ចាំការបង់ប្រាក់</Badge>
      <Badge variant="danger">ផុតកំណត់</Badge>
      <Badge variant="neutral">បានបោះបង់</Badge>
    </div>
  ),
}

export const KhmerLongLabel: Story = {
  args: { variant: 'info', children: 'រង់ចាំការបញ្ជាក់ពីធនាគារ' },
}
