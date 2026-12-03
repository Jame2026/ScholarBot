import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Accordion } from './Accordion'
import { Tabs } from './Tabs'
import { ToastProvider, useToast, type ToastApi } from './Toast'

const TABS = [
  { value: 'km', label: 'ខ្មែរ', content: 'ខ្លឹមសារខ្មែរ' },
  { value: 'en', label: 'English', content: 'English content' },
  { value: 'disabled', label: 'បិទ', content: 'មិនអាចប្រើ', disabled: true },
]

describe('Tabs', () => {
  it('renders tabs and the first panel by default', () => {
    render(<Tabs items={TABS} />)

    expect(screen.getByRole('tab', { name: 'ខ្មែរ' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('ខ្លឹមសារខ្មែរ')).toBeInTheDocument()
  })

  it('switches panels on click', async () => {
    render(<Tabs items={TABS} />)

    await userEvent.click(screen.getByRole('tab', { name: 'English' }))

    expect(screen.getByRole('tab', { name: 'English' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('English content')).toBeInTheDocument()
  })

  it('supports arrow-key navigation', async () => {
    render(<Tabs items={TABS} />)

    // Clicking focuses the tab through userEvent (which wraps updates in act).
    await userEvent.click(screen.getByRole('tab', { name: 'ខ្មែរ' }))
    await userEvent.keyboard('{ArrowRight}')

    expect(screen.getByRole('tab', { name: 'English' })).toHaveFocus()
  })

  it('marks disabled tabs as disabled', () => {
    render(<Tabs items={TABS} />)
    expect(screen.getByRole('tab', { name: 'បិទ' })).toHaveAttribute('data-disabled')
  })

  it('honours a controlled value', () => {
    render(<Tabs items={TABS} value="en" />)
    expect(screen.getByText('English content')).toBeInTheDocument()
  })

  it('reports value changes', async () => {
    const changes: string[] = []
    render(<Tabs items={TABS} onValueChange={(value) => changes.push(value)} />)

    await userEvent.click(screen.getByRole('tab', { name: 'English' }))

    expect(changes).toEqual(['en'])
  })
})

const SECTIONS = [
  { value: 'one', title: 'សំណួរទីមួយ', content: 'ចម្លើយទីមួយ' },
  { value: 'two', title: 'សំណួរទីពីរ', content: 'ចម្លើយទីពីរ' },
]

describe('Accordion', () => {
  it('renders collapsed sections by default', () => {
    render(<Accordion items={SECTIONS} />)

    expect(screen.getByRole('button', { name: 'សំណួរទីមួយ' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByText('ចម្លើយទីមួយ')).not.toBeInTheDocument()
  })

  it('expands a section on click', async () => {
    render(<Accordion items={SECTIONS} />)

    await userEvent.click(screen.getByRole('button', { name: 'សំណួរទីមួយ' }))

    expect(screen.getByRole('button', { name: 'សំណួរទីមួយ' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByText('ចម្លើយទីមួយ')).toBeInTheDocument()
  })

  it('closes the previous section when not multiple', async () => {
    render(<Accordion items={SECTIONS} />)

    await userEvent.click(screen.getByRole('button', { name: 'សំណួរទីមួយ' }))
    await userEvent.click(screen.getByRole('button', { name: 'សំណួរទីពីរ' }))

    expect(screen.queryByText('ចម្លើយទីមួយ')).not.toBeInTheDocument()
    expect(screen.getByText('ចម្លើយទីពីរ')).toBeInTheDocument()
  })

  it('allows several open when multiple is set', async () => {
    render(<Accordion items={SECTIONS} multiple />)

    await userEvent.click(screen.getByRole('button', { name: 'សំណួរទីមួយ' }))
    await userEvent.click(screen.getByRole('button', { name: 'សំណួរទីពីរ' }))

    expect(screen.getByText('ចម្លើយទីមួយ')).toBeInTheDocument()
    expect(screen.getByText('ចម្លើយទីពីរ')).toBeInTheDocument()
  })
})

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
        <button
          type="button"
          onClick={() => toast({ title: 'បរាជ័យ', variant: 'danger' })}
        >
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
