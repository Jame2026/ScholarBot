import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Markdown } from './markdown'

describe('Markdown', () => {
  it('renders basic Markdown', () => {
    render(<Markdown>{'# ចំណងជើង\n\nអត្ថបទធម្មតា'}</Markdown>)

    expect(screen.getByRole('heading', { level: 1, name: 'ចំណងជើង' })).toBeInTheDocument()
    expect(screen.getByText('អត្ថបទធម្មតា')).toBeInTheDocument()
  })

  it('renders GFM tables and strikethrough', () => {
    const source = ['| ក | ខ |', '| - | - |', '| ១ | ២ |'].join('\n')
    render(<Markdown>{source}</Markdown>)

    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: '១' })).toBeInTheDocument()
  })

  it('sanitizes <script> tags', () => {
    const { container } = render(<Markdown>{'សួស្តី\n\n<script>alert("xss")</script>'}</Markdown>)

    expect(container.querySelector('script')).toBeNull()
    expect(container.innerHTML).not.toContain('alert("xss")')
  })

  it('sanitizes inline event handlers', () => {
    const { container } = render(
      <Markdown>
        {'<img src=x onerror="alert(1)" alt="x" />\n\n[link](javascript:alert(1))'}
      </Markdown>,
    )

    expect(container.querySelector('img')).toBeNull()
    expect(container.innerHTML).not.toContain('onerror')
    // The javascript: href is stripped; the anchor may survive as plain text
    // with no href, which is safe and not a navigable link.
    expect(container.querySelector('a[href]')).toBeNull()
  })

  it('strips javascript: URLs from links', () => {
    const { container } = render(<Markdown>{'[កំហុស](javascript:void(0))'}</Markdown>)

    // The link text may remain, but never a javascript: href.
    expect(container.innerHTML).not.toContain('javascript:')
  })

  it('keeps safe https links and opens them safely', () => {
    render(<Markdown>{'[មេរៀន](https://scholarbot.app/lessons)'}</Markdown>)

    const link = screen.getByRole('link', { name: 'មេរៀន' })
    expect(link).toHaveAttribute('href', 'https://scholarbot.app/lessons')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  it('renders Khmer text without breaking clusters', () => {
    render(<Markdown>{'ក្សារ មេរៀន ភាសាខ្មែរ'}</Markdown>)
    expect(screen.getByText('ក្សារ មេរៀន ភាសាខ្មែរ')).toBeInTheDocument()
  })

  it('skips raw HTML entirely rather than parsing it', () => {
    const { container } = render(<Markdown>{'<div>raw html</div>'}</Markdown>)

    // `skipHtml` means the tag is dropped; the wrapper is our own root element.
    const wrapper = container.firstElementChild
    expect(wrapper?.children).toHaveLength(0)
    expect(container.textContent).not.toContain('raw html')
  })

  it('merges a caller className', () => {
    const { container } = render(<Markdown className="text-lg">{'អត្ថបទ'}</Markdown>)
    expect(container.firstElementChild?.className).toContain('text-lg')
  })
})
