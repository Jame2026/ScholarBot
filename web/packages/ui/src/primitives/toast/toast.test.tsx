import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ToastProvider, useToast, type ToastApi } from './toast'
/** Test harness that exposes the toast API through a button. */
function ToastHarness({ onReady }: { onReady?: (api: ToastApi) => void }) {
  const api = useToast()
  onReady?.(api)

  return (
    <button
      type="button"
      onClick={() => api.toast({ title: 'បានរក្សាទុក', description: 'មេរៀនរួចរាល់' })}
    >
      បង្ហាញ
    </button>
  )
}

describe('Toast', () => {
  it('shows a toast with title and description', async () => {
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'បង្ហាញ' }))

    await waitFor(() => {
      expect(screen.getByText('បានរក្សាទុក')).toBeInTheDocument()
    })
    expect(screen.getByText('មេរៀនរួចរាល់')).toBeInTheDocument()
  })

  it('dismisses a toast imperatively', async () => {
    let api: ToastApi | null = null

    render(
      <ToastProvider>
        <ToastHarness onReady={(next) => (api = next)} />
      </ToastProvider>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'បង្ហាញ' }))
    await screen.findByText('បានរក្សាទុក')

    // The imperative API updates React state, so it must run inside `act`.
    act(() => {
      api!.dismiss()
    })

    await waitFor(() => {
      expect(screen.queryByText('បានរក្សាទុក')).not.toBeInTheDocument()
    })
  })

  it('can show a danger toast', async () => {
    function DangerHarness() {
      const { toast } = useToast()
      return (
        <button type="button" onClick={() => toast({ title: 'បរាជ័យ', variant: 'danger' })}>
          ខុស
        </button>
      )
    }

    render(
      <ToastProvider>
        <DangerHarness />
      </ToastProvider>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'ខុស' }))

    await waitFor(() => {
      expect(screen.getByText('បរាជ័យ')).toBeInTheDocument()
    })
  })
})
