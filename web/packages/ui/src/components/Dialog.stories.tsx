import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

import { Button } from './Button'
import { Dialog } from './Dialog'

const meta = {
  title: 'Components/Dialog',
  component: Dialog,
  parameters: { layout: 'centered' },
  args: {
    trigger: <Button variant="secondary">បើកប្រអប់</Button>,
    title: 'បញ្ជាក់ការលុប',
    description: 'សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។',
    children: <p className="text-base">តើអ្នកប្រាកដទេថាចង់លុបមេរៀននេះ?</p>,
    footer: (
      <>
        <Button variant="ghost">បោះបង់</Button>
        <Button variant="danger">លុប</Button>
      </>
    ),
  },
} satisfies Meta<typeof Dialog>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Small: Story = {
  args: { size: 'sm', title: 'សារខ្លី' },
}

export const Large: Story = {
  args: { size: 'lg', title: 'លក្ខខណ្ឌប្រើប្រាស់' },
}

export const WithoutTrigger: Story = {
  render: function ControlledDialog() {
    const [open, setOpen] = useState(false)

    return (
      <div className="flex flex-col items-center gap-3">
        <Button onClick={() => setOpen(true)}>បើកដោយកូដ</Button>
        <Dialog
          open={open}
          onOpenChange={setOpen}
          title="ចាកចេញពីគណនី?"
          description="អ្នកនឹងត្រូវចូលម្តងទៀត ដើម្បីមើលមេរៀន។"
          footer={<Button onClick={() => setOpen(false)}>យល់ព្រម</Button>}
        >
          <p className="text-base">រាល់វឌ្ឍនភាពរបស់អ្នកត្រូវបានរក្សាទុក។</p>
        </Dialog>
      </div>
    )
  },
}

export const WithoutClose: Story = {
  args: { disablePointerDismissal: true, closeLabel: 'មិនបិទ' },
}

export const KhmerLongContent: Story = {
  args: {
    title: 'ការបង់ប្រាក់បានជោគជ័យ',
    description: 'ការជាវរបស់អ្នកកំពុងសកម្ម។ អ្នកអាចចាប់ផ្តើមរៀនបានហើយ។',
    children: (
      <p className="text-base leading-[1.7]">
        សូមអរគុណដែលបានជ្រើសរើស ScholarBot។ អ្នកអាចអានមេរៀនទាំងអស់ និងសួរគ្រូ AI
        បានច្រើនជាងមុន។
      </p>
    ),
  },
}
