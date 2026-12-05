import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Textarea } from './textarea'
describe('Textarea', () => {
  it('keeps Khmer line breaks', async () => {
    render(<Textarea aria-label="កំណត់ចំណាំ" defaultValue={'បន្ទាត់មួយ\nបន្ទាត់ពីរ'} />)

    expect(screen.getByRole('textbox', { name: 'កំណត់ចំណាំ' })).toHaveValue('បន្ទាត់មួយ\nបន្ទាត់ពីរ')
  })

  it('defaults to four rows and marks errors', () => {
    render(<Textarea aria-label="មតិ" invalid />)
    const textarea = screen.getByRole('textbox', { name: 'មតិ' })

    expect(textarea).toHaveAttribute('rows', '4')
    expect(textarea).toHaveAttribute('aria-invalid', 'true')
  })
})
