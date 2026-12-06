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

vi.mock('@scholarbot/utils', () => ({ formatNumber: (value: number) => String(value) }))

vi.mock('@/shared/components/app-link', () => ({
  AppLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}))

function section(
  overrides: Partial<LessonSection> & Pick<LessonSection, 'id'>,
): LessonSection {
  return {
    type: 'text',
    heading_km: null,
    body_km: '',
    sort_order: 0,
    ...overrides,
  }
}

const SECTIONS: LessonSection[] = [
  section({
    id: 'section-3',
    type: 'summary',
    heading_km: 'សេចក្តីសង្ខេប',
    body_km: 'សេចក្តីសង្ខេបនៃមេរៀន',
    sort_order: 3,
  }),
  section({
    id: 'section-1',
    type: 'text',
    heading_km: 'ការណែនាំ',
    body_km: 'ខ្លឹមសារមេរៀន',
    sort_order: 1,
  }),
  section({
    id: 'section-2',
    type: 'exercise',
    heading_km: 'លំហាត់',
    body_km: 'ចូរដោះស្រាយលំហាត់ខាងក្រោម',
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

    expect(screen.getByRole('heading', { name: '1. ការណែនាំ · lessons.sectionKind.text' })).toBeInTheDocument()
    expect(screen.getByText('ខ្លឹមសារមេរៀន')).toBeInTheDocument()
    expect(screen.getAllByTestId('markdown')).toHaveLength(3)
  })

  it('shows an empty state when a lesson has no sections', async () => {
    render(await LessonSections({ sections: [], locale: 'km' }))

    expect(screen.getByText('lessons.reader.noSections')).toBeInTheDocument()
    expect(screen.queryAllByRole('article')).toHaveLength(0)
  })

  it('links only exercises to the tutor, prefilled with the exercise', async () => {
    render(
      await LessonSections({
        sections: SECTIONS,
        locale: 'km',
        askTutorHref: (question) => '/km/tutor?q=' + encodeURIComponent(question),
      }),
    )

    const links = screen.getAllByRole('link', { name: 'lessons.reader.askTutor' })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute(
      'href',
      '/km/tutor?q=' + encodeURIComponent('ចូរដោះស្រាយលំហាត់ខាងក្រោម'),
    )
  })
})
