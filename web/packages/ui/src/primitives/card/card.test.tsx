import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Card } from './card'
describe('Card', () => {
  it('renders a title, description, body, and footer', () => {
    render(
      <Card title="មេរៀនថ្មី" description="ចាប់ផ្តើមអាន" footer={<button type="button">បន្ត</button>}>
        <p>ខ្លឹមសារ</p>
      </Card>,
    )

    expect(screen.getByRole('heading', { name: 'មេរៀនថ្មី' })).toBeInTheDocument()
    expect(screen.getByText('ចាប់ផ្តើមអាន')).toBeInTheDocument()
    expect(screen.getByText('ខ្លឹមសារ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'បន្ត' })).toBeInTheDocument()
  })

  it('renders with no optional props', () => {
    render(<Card>ខ្លឹមសារ</Card>)
    expect(screen.getByText('ខ្លឹមសារ')).toBeInTheDocument()
  })

  it('supports a flush layout without body padding', () => {
    const { container } = render(<Card flush>{<p>តារាង</p>}</Card>)
    expect(container.firstElementChild?.className).toContain('overflow-hidden')
  })
})
