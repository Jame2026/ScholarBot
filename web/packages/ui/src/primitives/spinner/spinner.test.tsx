import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Spinner } from './spinner'
describe('Spinner', () => {
  it('announces a label as a status region', () => {
    render(<Spinner label="កំពុងផ្ទុក" />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getByText('កំពុងផ្ទុក')).toBeInTheDocument()
  })

  it('is decorative when the label is empty', () => {
    const { container } = render(<Spinner label="" />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
  })
})
