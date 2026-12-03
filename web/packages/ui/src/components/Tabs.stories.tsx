import type { Meta, StoryObj } from '@storybook/react-vite'

import { Tabs } from './Tabs'

const ITEMS = [
  {
    value: 'text',
    label: 'អត្ថបទ',
    content: (
      <p className="leading-[1.7]">
        សមីការដឺក្រេទីពីរ គឺជាសមីការដែលមានទម្រង់ ax² + bx + c = 0 ដែល a ≠ 0។
      </p>
    ),
  },
  {
    value: 'example',
    label: 'ឧទាហរណ៍',
    content: <p className="leading-[1.7]">ដោះស្រាយ x² - 5x + 6 = 0។ ចម្លើយគឺ x = 2 ឬ x = 3។</p>,
  },
  {
    value: 'exercise',
    label: 'លំហាត់',
    content: <p className="leading-[1.7]">ដោះស្រាយ x² - 7x + 12 = 0។</p>,
  },
  {
    value: 'disabled',
    label: 'មិនអាចប្រើ',
    content: <p>មិនមាន</p>,
    disabled: true,
  },
]

const meta = {
  title: 'Components/Tabs',
  component: Tabs,
  parameters: { layout: 'centered' },
  args: { items: ITEMS },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Tabs>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const SecondTabActive: Story = {
  args: { defaultValue: 'example' },
}

export const WithDisabledTab: Story = {
  args: { items: ITEMS },
}

export const Vertical: Story = {
  args: { orientation: 'vertical' },
}

export const TwoTabs: Story = {
  args: { items: ITEMS.slice(0, 2) },
}
