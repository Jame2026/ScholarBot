import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Accordion } from './accordion'
const SECTIONS = [
  { value: 'one', title: 'សំណួរទីមួយ', content: 'ចម្លើយទីមួយ' },
  { value: 'two', title: 'សំណួរទីពីរ', content: 'ចម្លើយទីពីរ' },
]

describe('Accordion', () => {
  it('renders collapsed sections by default', () => {
    render(<Accordion items={SECTIONS} />)

    expect(screen.getByRole('button', { name: 'សំណួរទីមួយ' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('ចម្លើយទីមួយ')).not.toBeInTheDocument()
  })

  it('expands a section on click', async () => {
    render(<Accordion items={SECTIONS} />)

    await userEvent.click(screen.getByRole('button', { name: 'សំណួរទីមួយ' }))

    expect(screen.getByRole('button', { name: 'សំណួរទីមួយ' })).toHaveAttribute('aria-expanded', 'true')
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
