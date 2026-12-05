import type { Meta, StoryObj } from '@storybook/react-vite'

import { Accordion } from './accordion'

const ITEMS = [
  {
    value: 'what',
    title: 'តើ ScholarBot ជាអ្វី?',
    content: 'វេទិការៀនដែលជួយសិស្សរៀនមេរៀនតាមកម្រិតថ្នាក់ ជាមួយគ្រូបង្រៀន AI។',
  },
  {
    value: 'price',
    title: 'តម្លៃប្រើប្រាស់ប៉ុន្មាន?',
    content: 'មានគម្រោងប្រចាំខែ និងប្រចាំឆ្នាំ ដោយអាចបង់ប្រាក់តាម QR ឬកាត។',
  },
  {
    value: 'offline',
    title: 'អាចរៀនដោយគ្មានអ៊ីនធឺណិតបានទេ?',
    content: 'មេរៀនដែលបានអានថ្មីៗត្រូវបានរក្សាទុកក្នុងឧបករណ៍ ដើម្បីអានពេលក្រោយ។',
  },
]

const meta = {
  title: 'Primitives/Accordion',
  component: Accordion,
  parameters: { layout: 'centered' },
  args: { items: ITEMS },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Accordion>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Multiple: Story = {
  args: { multiple: true, defaultValue: ['what', 'price'] },
}

export const DisabledItem: Story = {
  args: {
    items: [ITEMS[0]!, { ...ITEMS[1]!, disabled: true }, ITEMS[2]!],
  },
}

export const KhmerLongTitle: Story = {
  args: {
    items: [
      {
        value: 'long',
        title: 'សេចក្តីផ្តើមអំពីសមីការដឺក្រេទីពីរ និងការប្រើប្រាស់ក្នុងជីវិតប្រចាំថ្ងៃ',
        content: 'សមីការដឺក្រេទីពីរមានទម្រង់ ax² + bx + c = 0 ហើយដោះស្រាយដោយរូបមន្តស្តង់ដារ។',
      },
    ],
  },
}
