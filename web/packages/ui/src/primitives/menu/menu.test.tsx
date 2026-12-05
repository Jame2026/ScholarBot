import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Menu } from './menu'

const ITEMS = [{ label: 'កែប្រែ' }, { label: 'ចម្លង' }]

describe('Menu', () => {
  it('opens from its trigger and lists the items', async () => {
    render(<Menu trigger={<button type="button">ជម្រើស</button>} items={ITEMS} />)

    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'ជម្រើស' }))

    expect(await screen.findByRole('menuitem', { name: 'កែប្រែ' })).toBeInTheDocument()
    expect(screen.getAllByRole('menuitem')).toHaveLength(2)
  })

  it('reports the selected item', async () => {
    const onSelect = vi.fn()
    render(
      <Menu
        trigger={<button type="button">ជម្រើស</button>}
        items={[{ label: 'កែប្រែ', onSelect }]}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'ជម្រើស' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'កែប្រែ' }))

    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('does not invoke a disabled item', async () => {
    const onSelect = vi.fn()
    render(
      <Menu
        trigger={<button type="button">ជម្រើស</button>}
        items={[{ label: 'លុប', onSelect, disabled: true }]}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'ជម្រើស' }))
    const item = await screen.findByRole('menuitem', { name: 'លុប' })

    expect(item).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(item)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('labels an icon-only trigger for assistive tech', () => {
    render(<Menu trigger={<button type="button">⋮</button>} triggerLabel="សកម្មភាព" items={ITEMS} />)

    expect(screen.getByRole('button', { name: 'សកម្មភាព' })).toBeInTheDocument()
  })
})
