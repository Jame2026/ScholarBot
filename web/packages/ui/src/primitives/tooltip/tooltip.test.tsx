import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Tooltip } from './tooltip'

describe('Tooltip', () => {
  it('shows its content on hover', async () => {
    render(
      <Tooltip content="ព័ត៌មានបន្ថែម" delay={0}>
        <button type="button">ជំនួយ</button>
      </Tooltip>,
    )

    expect(screen.queryByText('ព័ត៌មានបន្ថែម')).not.toBeInTheDocument()

    await userEvent.hover(screen.getByRole('button', { name: 'ជំនួយ' }))

    expect(await screen.findByText('ព័ត៌មានបន្ថែម')).toBeInTheDocument()
  })

  it('keeps the trigger element and its semantics', () => {
    render(
      <Tooltip content="ព័ត៌មានបន្ថែម">
        <button type="button">ជំនួយ</button>
      </Tooltip>,
    )

    expect(screen.getByRole('button', { name: 'ជំនួយ' })).toBeInTheDocument()
  })

  it('stays closed while disabled', async () => {
    render(
      <Tooltip content="ព័ត៌មានបន្ថែម" delay={0} disabled>
        <button type="button">ជំនួយ</button>
      </Tooltip>,
    )

    await userEvent.hover(screen.getByRole('button', { name: 'ជំនួយ' }))

    expect(screen.queryByText('ព័ត៌មានបន្ថែម')).not.toBeInTheDocument()
  })
})
