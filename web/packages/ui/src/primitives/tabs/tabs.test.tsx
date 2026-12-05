import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Tabs } from './tabs'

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
