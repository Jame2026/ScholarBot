import { getTranslations } from 'next-intl/server'

import type { LessonSection } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { cn, Badge, Markdown } from '@scholarbot/ui'

import { localizedText } from '@/shared/lib/localized-text'

import { SECTION_KIND_LABEL_KEYS, sortSections, type SectionKind } from './types'

export interface Props {
  readonly sections: readonly LessonSection[]
  readonly locale: Locale
  readonly className?: string
}

const KIND_STYLES: Readonly<Record<SectionKind, string>> = {
  text: 'border-border bg-surface',
  example: 'border-brand-200 bg-brand-50',
  exercise: 'border-warning-500/40 bg-warning-500/10',
  summary: 'border-info-500/40 bg-info-500/10',
}

function isSectionKind(value: string): value is SectionKind {
  return value === 'text' || value === 'example' || value === 'exercise' || value === 'summary'
}

/**
 * Renders lesson content.
 *
 * Sections arrive as structured data (`text|example|exercise|summary`) and are
 * rendered in `sort_order`, never as raw HTML (FRONTEND_ARCHITECTURE.md §7/§9.1).
 * Markdown is sanitized inside `@scholarbot/ui`'s `Markdown` component.
 */
export async function LessonSections({ sections, locale, className }: Props) {
  const t = await getTranslations('lessons')
  const ordered = sortSections(sections)

  if (ordered.length === 0) {
    return (
      <p
        className={cn(
          'rounded-xl border border-dashed border-border-strong p-6 text-center text-foreground-muted',
          className,
        )}
      >
        {t('reader.noSections')}
      </p>
    )
  }

  return (
    <div className={cn('space-y-5', className)}>
      {ordered.map((section) => {
        const kind: SectionKind = isSectionKind(section.kind) ? section.kind : 'text'
        const heading = localizedText(locale, section.title_km, section.title_en)

        return (
          <article
            key={section.public_id}
            data-section-kind={kind}
            className={cn('rounded-2xl border p-4 shadow-sm sm:p-5', KIND_STYLES[kind])}
          >
            <header className="mb-2 flex flex-wrap items-center gap-2">
              <Badge
                variant={kind === 'exercise' ? 'warning' : kind === 'summary' ? 'info' : 'neutral'}
              >
                {t(SECTION_KIND_LABEL_KEYS[kind])}
              </Badge>
              {heading ? <h3 className="text-lg font-semibold leading-relaxed">{heading}</h3> : null}
            </header>
            <Markdown className="space-y-3 text-base leading-relaxed">{section.body_md}</Markdown>
          </article>
        )
      })}
    </div>
  )
}
