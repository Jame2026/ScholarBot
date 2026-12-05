import type { Meta, StoryObj } from '@storybook/react-vite'

import { Spinner } from './spinner'

const meta = {
  title: 'Primitives/Spinner',
  component: Spinner,
  parameters: { layout: 'centered' },
  args: { size: 'md', label: 'កំពុងផ្ទុក...' },
  argTypes: {
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
  },
} satisfies Meta<typeof Spinner>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <Spinner size="sm" label="តូច" />
      <Spinner size="md" label="ធម្មតា" />
      <Spinner size="lg" label="ធំ" />
    </div>
  ),
}

export const Decorative: Story = {
  args: { label: '' },
}

export const KhmerLabel: Story = {
  args: { label: 'កំពុងផ្ទុកមេរៀន សូមរង់ចាំ' },
}
