import type { Meta, StoryObj } from '@storybook/react-vite'

import { Textarea } from './textarea'

const meta = {
  title: 'Primitives/Textarea',
  component: Textarea,
  parameters: { layout: 'centered' },
  args: {
    'aria-label': 'សំណួររបស់អ្នក',
    defaultValue: 'តើខ្ញុំអាចរៀនមេរៀនដែលខកខានវិញដោយរបៀបណា?',
    rows: 4,
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Textarea>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Invalid: Story = {
  args: { invalid: true, defaultValue: '' },
}

export const Disabled: Story = {
  args: { disabled: true },
}

export const KhmerLongText: Story = {
  args: {
    rows: 6,
    defaultValue: 'សូមពន្យល់អំពីសមីការដឺក្រេទីពីរ និងរបៀបដោះស្រាយវាដោយប្រើរូបមន្តស្តង់ដារ ព្រមទាំងលំហាត់ឧទាហរណ៍មួយចំនួន។',
  },
}
