import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EmptyState } from './empty-state'
describe('EmptyState', () => {
  it('renders title, description, and action', () => {
    render(
      <EmptyState
        title="មិនមានមេរៀនទេ"
        description="ជ្រើសរើសមុខវិជ្ជាផ្សេង"
        action={<button type="button">មើលទាំងអស់</button>}
      />,
    )

    expect(screen.getByText('មិនមានមេរៀនទេ')).toBeInTheDocument()
    expect(screen.getByText('ជ្រើសរើសមុខវិជ្ជាផ្សេង')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'មើលទាំងអស់' })).toBeInTheDocument()
  })

  it('announces itself as a status region', () => {
    render(<EmptyState title="ទទេ" />)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})
