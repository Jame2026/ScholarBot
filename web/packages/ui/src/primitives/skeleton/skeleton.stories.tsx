import type { Meta, StoryObj } from '@storybook/react-vite'

import { Skeleton } from './skeleton'

const meta = {
  title: 'Primitives/Skeleton',
  component: Skeleton,
  parameters: { layout: 'centered' },
  args: { variant: 'text', lines: 1 },
  argTypes: {
    variant: { control: 'select', options: ['text', 'rect', 'circle'] },
    lines: { control: { type: 'number', min: 1, max: 6 } },
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Skeleton>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const TextLines: Story = {
  args: { lines: 4 },
}

export const Rect: Story = {
  args: { variant: 'rect' },
}

export const Circle: Story = {
  args: { variant: 'circle' },
}

export const KhmerTextBlock: Story = {
  args: { lines: 3 },
}
