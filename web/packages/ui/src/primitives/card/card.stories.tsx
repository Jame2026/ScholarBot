import type { Meta, StoryObj } from '@storybook/react-vite'

import { Badge } from '../badge'
import { Button } from '../button'
import { Card } from './card'

const meta = {
  title: 'Primitives/Card',
  component: Card,
  parameters: { layout: 'centered' },
  args: {
    title: 'មេរៀនដែលបានអានថ្មីៗ',
    description: 'បន្តពីកន្លែងដែលអ្នកបានឈប់',
    children: (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base">សមីការដឺក្រេទីពីរ</span>
          <Badge variant="success">បានបញ្ចប់</Badge>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-base">អនុគមន៍ និងក្រាហ្វ</span>
          <Badge variant="neutral">បន្ត</Badge>
        </div>
      </div>
    ),
    footer: <Button variant="secondary">មើលទាំងអស់</Button>,
  },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Card>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const TitleOnly: Story = {
  args: { description: undefined, footer: undefined },
}

export const BodyOnly: Story = {
  args: { title: undefined, description: undefined, footer: undefined },
}

export const Flush: Story = {
  args: { flush: true, footer: undefined },
}

export const KhmerLongTitle: Story = {
  args: {
    title: 'សេចក្តីផ្តើមអំពីសមីការដឺក្រេទីពីរ និងការប្រើប្រាស់ក្នុងជីវិតប្រចាំថ្ងៃ',
    description: 'មេរៀននេះពន្យល់ពីរបៀបដោះស្រាយសមីការដឺក្រេទីពីរជាភាសាខ្មែរ',
  },
}
