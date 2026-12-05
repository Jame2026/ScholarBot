import type { Meta, StoryObj } from '@storybook/react-vite'

import { IconButton } from './icon-button'

const CloseIcon = (
  <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
    <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
  </svg>
)

const meta = {
  title: 'Primitives/IconButton',
  component: IconButton,
  parameters: { layout: 'centered' },
  args: { label: 'បិទ', children: CloseIcon },
  argTypes: {
    variant: { control: 'select', options: ['ghost', 'secondary', 'danger'] },
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
  },
} satisfies Meta<typeof IconButton>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Variants: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <IconButton label="បិទ" variant="ghost">
        {CloseIcon}
      </IconButton>
      <IconButton label="បិទ" variant="secondary">
        {CloseIcon}
      </IconButton>
      <IconButton label="លុប" variant="danger">
        {CloseIcon}
      </IconButton>
    </div>
  ),
}

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <IconButton label="តូច" size="sm">
        {CloseIcon}
      </IconButton>
      <IconButton label="ធម្មតា" size="md">
        {CloseIcon}
      </IconButton>
      <IconButton label="ធំ" size="lg">
        {CloseIcon}
      </IconButton>
    </div>
  ),
}

export const Loading: Story = {
  args: { label: 'កំពុងរក្សាទុក', loading: true },
}

export const Disabled: Story = {
  args: { label: 'មិនអាចប្រើ', disabled: true },
}

export const KhmerLabel: Story = {
  args: { label: 'បិទប្រអប់សន្ទនា' },
}
