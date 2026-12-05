import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Popover } from './popover'

describe('Popover', () => {
  it('opens from its trigger and shows the content', async () => {
    render(
      <Popover trigger={<button type="button">ជំនួយ</button>}>
        <p>អត្ថបទជំនួយ</p>
      </Popover>,
    )

    expect(screen.queryByText('អត្ថបទជំនួយ')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'ជំនួយ' }))

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('អត្ថបទជំនួយ')).toBeInTheDocument()
  })

  it('closes on Escape', async () => {
    render(
      <Popover trigger={<button type="button">ជំនួយ</button>}>
        <p>អត្ថបទជំនួយ</p>
      </Popover>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'ជំនួយ' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('shows a modal close button', async () => {
    render(
      <Popover modal closeLabel="បិទជំនួយ" trigger={<button type="button">ជំនួយ</button>}>
        <p>អត្ថបទជំនួយ</p>
      </Popover>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'ជំនួយ' }))
    await screen.findByRole('dialog')
    await userEvent.click(screen.getByRole('button', { name: 'បិទជំនួយ' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('honours a controlled open state', () => {
    const { rerender } = render(
      <Popover open={false} trigger={<button type="button">ជំនួយ</button>}>
        <p>អត្ថបទជំនួយ</p>
      </Popover>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    rerender(
      <Popover open trigger={<button type="button">ជំនួយ</button>}>
        <p>អត្ថបទជំនួយ</p>
      </Popover>,
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
