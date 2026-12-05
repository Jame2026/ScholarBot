import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Dialog } from './dialog'

describe('Dialog', () => {
  it('opens from its trigger and shows the content', async () => {
    render(
      <Dialog
        trigger={<button type="button">បើក</button>}
        title="លុបមេរៀន?"
        description="សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ"
      >
        <p>ខ្លឹមសារ</p>
      </Dialog>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'បើក' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('លុបមេរៀន?')).toBeInTheDocument()
    expect(screen.getByText('សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ')).toBeInTheDocument()
  })

  it('is labelled by its title and described by its description', async () => {
    render(
      <Dialog
        trigger={<button type="button">បើក</button>}
        title="ចាកចេញ?"
        description="អ្នកនឹងត្រូវចូលម្តងទៀត"
      >
        <p>ខ្លឹមសារ</p>
      </Dialog>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'បើក' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAccessibleName('ចាកចេញ?')
    expect(dialog).toHaveAccessibleDescription('អ្នកនឹងត្រូវចូលម្តងទៀត')
  })

  it('closes on Escape (keyboard)', async () => {
    render(
      <Dialog defaultOpen title="សំណួរ">
        <p>ខ្លឹមសារ</p>
      </Dialog>,
    )

    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('closes from the close button', async () => {
    const onOpenChange = vi.fn()

    render(
      <Dialog defaultOpen onOpenChange={onOpenChange} title="សំណួរ" closeLabel="បិទប្រអប់">
        <p>ខ្លឹមសារ</p>
      </Dialog>,
    )

    await screen.findByRole('dialog')
    await userEvent.click(screen.getByRole('button', { name: 'បិទប្រអប់' }))

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenLastCalledWith(false)
    })
  })

  it('renders a footer action row', async () => {
    render(
      <Dialog
        defaultOpen
        title="បញ្ជាក់"
        footer={
          <>
            <button type="button">បោះបង់</button>
            <button type="button">យល់ព្រម</button>
          </>
        }
      >
        <p>ខ្លឹមសារ</p>
      </Dialog>,
    )

    await screen.findByRole('dialog')
    expect(screen.getByRole('button', { name: 'យល់ព្រម' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'បោះបង់' })).toBeInTheDocument()
  })

  it('honours controlled open state', () => {
    const { rerender } = render(
      <Dialog open={false} title="សំណួរ">
        <p>ខ្លឹមសារ</p>
      </Dialog>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    rerender(
      <Dialog open title="សំណួរ">
        <p>ខ្លឹមសារ</p>
      </Dialog>,
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
