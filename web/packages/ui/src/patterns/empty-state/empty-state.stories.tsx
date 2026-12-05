import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '../../primitives/button'
import { EmptyState } from './empty-state'

const meta = {
  title: 'Patterns/EmptyState',
  component: EmptyState,
  parameters: { layout: 'centered' },
  args: {
    title: 'មិនមានមេរៀនទេ',
    description: 'ជ្រើសរើសមុខវិជ្ជាមួយផ្សេង ដើម្បីមើលមេរៀនដែលមាន។',
  },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EmptyState>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const WithAction: Story = {
  args: {
    action: <Button variant="secondary">មើលមុខវិជ្ជាទាំងអស់</Button>,
  },
}

export const WithIcon: Story = {
  args: {
    icon: (
      <svg viewBox="0 0 24 24" className="size-10 fill-none stroke-current stroke-1.5">
        <circle cx="12" cy="12" r="9" />
        <path d="M8.5 12.5 11 15l4.5-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
}

export const KhmerLongDescription: Story = {
  args: {
    title: 'មិនទាន់មានវឌ្ឍនភាពទេ',
    description: 'អ្នកមិនទាន់បានអានមេរៀនណាមួយនៅឡើយទេ។ ចាប់ផ្តើមអានមេរៀនដំបូង ដើម្បីតាមដានវឌ្ឍនភាពរបស់អ្នក។',
  },
}
