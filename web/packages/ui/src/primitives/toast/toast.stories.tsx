import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '../button'
import { ToastProvider, useToast } from './toast'

const meta = {
  title: 'Primitives/Toast',
  component: ToastProvider,
  parameters: { layout: 'centered' },
  // `children` is required by the provider; every story supplies its own render
  // output, and the decorator supplies the actual provider instance.
  args: { children: null },
  decorators: [
    (Story) => (
      <ToastProvider>
        <Story />
      </ToastProvider>
    ),
  ],
} satisfies Meta<typeof ToastProvider>

export default meta
type Story = StoryObj<typeof meta>

/** Buttons that fire each toast tone. */
function ToastButtons() {
  const { toast } = useToast()

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        onClick={() => toast({ title: 'ព័ត៌មាន', description: 'មេរៀនថ្មីបានមកដល់' })}
      >
        ព័ត៌មាន
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            title: 'បានរក្សាទុក',
            description: 'វឌ្ឍនភាពរបស់អ្នកត្រូវបានរក្សាទុក',
            variant: 'success',
          })
        }
      >
        ជោគជ័យ
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast({ title: 'សូមពិនិត្យ', description: 'អ្នកនៅសល់សំណួរ ២ ប៉ុណ្ណោះ', variant: 'warning' })
        }
      >
        ប្រយ័ត្ន
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast({ title: 'បរាជ័យ', description: 'មិនអាចភ្ជាប់បណ្តាញបានទេ', variant: 'danger' })
        }
      >
        បរាជ័យ
      </Button>
    </div>
  )
}

export const Default: Story = {
  render: () => <ToastButtons />,
}

export const Success: Story = {
  render: function SuccessToast() {
    const { toast } = useToast()
    return (
      <Button variant="secondary" onClick={() => toast({ title: 'បានរក្សាទុក', variant: 'success' })}>
        បង្ហាញជោគជ័យ
      </Button>
    )
  },
}

export const Danger: Story = {
  render: function DangerToast() {
    const { toast } = useToast()
    return (
      <Button
        variant="secondary"
        onClick={() => toast({ title: 'បរាជ័យ', description: 'សូមព្យាយាមម្តងទៀត', variant: 'danger' })}
      >
        បង្ហាញបរាជ័យ
      </Button>
    )
  },
}

export const LongKhmerDescription: Story = {
  render: function LongToast() {
    const { toast } = useToast()
    return (
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            title: 'មិនអាចបង់ប្រាក់បានទេ',
            description: 'ការបញ្ជាក់ពីធនាគារយឺតជាងធម្មតា។ សូមរង់ចាំ ឬព្យាយាមម្តងទៀតនៅពេលក្រោយ។',
            variant: 'warning',
            duration: 0,
          })
        }
      >
        បង្ហាញសារវែង
      </Button>
    )
  },
}
