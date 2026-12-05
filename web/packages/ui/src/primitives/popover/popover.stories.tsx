import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '../button'
import { Popover } from './popover'

const meta = {
  title: 'Primitives/Popover',
  component: Popover,
  parameters: { layout: 'centered' },
  args: {
    trigger: <Button variant="secondary">មើលព័ត៌មាន</Button>,
    children: (
      <div className="flex flex-col gap-1">
        <p className="font-medium">ព័ត៌មានមេរៀន</p>
        <p className="text-sm text-foreground-muted">មេរៀននេះមាន ១២ ផ្នែក និងលំហាត់ ៨ ។</p>
      </div>
    ),
    side: 'bottom',
    align: 'start',
  },
  argTypes: {
    side: { control: 'select', options: ['top', 'bottom', 'left', 'right'] },
    align: { control: 'select', options: ['start', 'center', 'end'] },
  },
} satisfies Meta<typeof Popover>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Modal: Story = {
  args: { modal: true, closeLabel: 'បិទព័ត៌មាន' },
}

export const KhmerLongContent: Story = {
  args: {
    children: (
      <p className="text-base leading-[1.7]">
        ដើម្បីបន្តការរៀន អ្នកត្រូវអានមេរៀនទាំងអស់ រួចឆ្លើយសំណួរខ្លីៗ ដើម្បីរក្សាការចងចាំ។
      </p>
    ),
  },
}
