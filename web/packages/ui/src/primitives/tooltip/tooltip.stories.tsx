import type { Meta, StoryObj } from '@storybook/react-vite'

import { IconButton } from '../icon-button'
import { Tooltip } from './tooltip'

const infoIcon = (
  <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
    <circle cx="8" cy="8" r="6.5" />
    <path d="M8 7v4M8 4.75v.5" strokeLinecap="round" />
  </svg>
)

const meta = {
  title: 'Primitives/Tooltip',
  component: Tooltip,
  parameters: { layout: 'centered' },
  args: {
    content: 'ព័ត៌មានបន្ថែមអំពីការប្រើប្រាស់',
    children: <IconButton label="ជំនួយ">{infoIcon}</IconButton>,
    side: 'top',
  },
  argTypes: {
    side: { control: 'select', options: ['top', 'bottom', 'left', 'right'] },
  },
} satisfies Meta<typeof Tooltip>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Disabled: Story = {
  args: { disabled: true },
}

export const KhmerLongContent: Story = {
  args: {
    content: 'សូមចុចប៊ូតុងនេះ ដើម្បីមើលការណែនាំអំពីការឆ្លើយសំណួរ និងការប្រើប្រាស់ quota ប្រចាំថ្ងៃ',
  },
}
