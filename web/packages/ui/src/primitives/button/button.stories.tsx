import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from './button'

const meta = {
  title: 'Primitives/Button',
  component: Button,
  parameters: { layout: 'centered' },
  args: { children: 'ចាប់ផ្តើមរៀន' },
  argTypes: {
    variant: { control: 'select', options: ['primary', 'secondary', 'ghost', 'danger'] },
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
  },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="primary">ចាប់ផ្តើម</Button>
      <Button variant="secondary">មើលតម្លៃ</Button>
      <Button variant="ghost">បោះបង់</Button>
      <Button variant="danger">លុបគណនី</Button>
    </div>
  ),
}

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm">តូច</Button>
      <Button size="md">ធម្មតា (៤៤px)</Button>
      <Button size="lg">ធំ</Button>
    </div>
  ),
}

export const Loading: Story = {
  args: { loading: true, children: 'កំពុងរក្សាទុក' },
}

export const Disabled: Story = {
  args: { disabled: true, children: 'មិនអាចប្រើ' },
}

export const FullWidth: Story = {
  args: { fullWidth: true, size: 'lg', children: 'បង់ប្រាក់ ១២០,០០០៛' },
}

export const KhmerLongLabel: Story = {
  args: {
    size: 'lg',
    fullWidth: true,
    children: 'បន្តទៅការបង់ប្រាក់ដោយស្កេនកូដ QR',
  },
}

export const AsLink: Story = {
  args: {
    variant: 'secondary',
    render: <a href="/lessons" />,
    nativeButton: false,
    children: 'មើលមេរៀនទាំងអស់',
  },
}
