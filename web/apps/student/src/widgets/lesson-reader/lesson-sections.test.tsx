import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { LessonSection } from '@scholarbot/api-client'

import { LessonSections } from './lesson-sections'

/**
 * Section rendering is asserted by behavior: order, section kind, localized
 * heading and Khmer body text must all survive the trip from structured data.
 *
 * `@scholarbot/ui` is mocked because this test owns the reader's composition,
 * not the design-system implementation (which has its own tests).
 */
vi.mock('next-intl/server', () => ({
  // Mirrors next-intl: a namespaced translator prefixes every key with the
  // namespace passed to `getTranslations`, so assertions can use full keys.
  getTranslations: async (namespace: string) => (key: string) => `${namespace}.${key}`,
}))

vi.mock('@scholarbot/ui', () => ({
  // The real `cn` merges Tailwind classes; joining is enough for markup assertions.
  cn: (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' '),
  Badge: ({ children }: { children: React.ReactNode }) => <span data-testid="badge">{children}</span>,
  Markdown: ({ children }: { children: string }) => <div data-testid="markdown">{children}</div>,
}))

function section(
  overrides: Partial<LessonSection> & Pick<LessonSection, 'public_id'>,
): LessonSection {
  return {
    kind: 'text',
    title_km: null,
    title_en: null,
    body_md: '',
    sort_order: 0,
    ...overrides,
  }
}

const SECTIONS: LessonSection[] = [
  section({
    public_id: 'section-3',
    kind: 'summary',
    title_km: 'សេចក្តីសង្ខេប',
    body_md: 'សេចក្តីសង្ខេបនៃមេរៀន',
    sort_order: 3,
  }),
  section({
    public_id: 'section-1',
    kind: 'text',
    title_km: 'ការណែនាំ',
    body_md: 'ខ្លឹមសារមេរៀន',
    sort_order: 1,
  }),
  section({
    public_id: 'section-2',
    kind: 'exercise',
    title_km: 'លំហាត់',
    body_md: 'ចូរដោះស្រាយលំហាត់ខាងក្រោម',
    sort_order: 2,
  }),
]

describe('LessonSections', () => {
  it('renders sections in sort_order regardless of API array order', async () => {
    render(await LessonSections({ sections: SECTIONS, locale: 'km' }))

    const articles = screen.getAllByRole('article')
    expect(articles.map((node) => node.getAttribute('data-section-kind'))).toEqual([
      'text',
      'exercise',
      'summary',
    ])
  })

  it('renders Khmer headings and body text unchanged', async () => {
    render(await LessonSections({ sections: SECTIONS, locale: 'km' }))

    expect(screen.getByText('ការណែនាំ')).toBeInTheDocument()
    expect(screen.getByText('ខ្លឹមសារមេរៀន')).toBeInTheDocument()
    expect(screen.getAllByTestId('markdown')).toHaveLength(3)
  })

  it('shows an empty state when a lesson has no sections', async () => {
    render(await LessonSections({ sections: [], locale: 'km' }))

    expect(screen.getByText('lessons.reader.noSections')).toBeInTheDocument()
    expect(screen.queryAllByRole('article')).toHaveLength(0)
  })

  it('falls back to Khmer when an English heading is missing', async () => {
    render(
      await LessonSections({
        sections: [
          section({ public_id: 's1', kind: 'text', title_km: 'មេរៀនទី១', title_en: null }),
        ],
        locale: 'en',
      }),
    )

    expect(screen.getByText('មេរៀនទី១')).toBeInTheDocument()
  })
})
