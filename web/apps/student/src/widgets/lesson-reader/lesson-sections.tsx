import { getTranslations } from 'next-intl/server'

import type { LessonSection } from '@scholarbot/api-client'
import type { Locale } from '@scholarbot/i18n'
import { cn, Markdown } from '@scholarbot/ui'
import { formatNumber } from '@scholarbot/utils'

import { AppLink as Link } from '@/shared/components/app-link'
import { TutorIcon } from '@/shared/components/icons'

import { SECTION_KIND_LABEL_KEYS, sortSections, type SectionKind } from './types'

export interface Props {
  readonly sections: readonly LessonSection[]
  readonly locale: Locale
  /** Prefills the tutor with an exercise when set; omitted where asking is unavailable. */
  readonly askTutorHref?: (question: string) => string
  readonly className?: string
}

const KIND_STYLES: Readonly<Record<SectionKind, string>> = {
  text: 'border-border bg-surface-raised',
  example: 'border-border bg-brand-50',
  exercise: 'border-border bg-surface-raised',
  summary: 'border-border bg-info-container/40',
}

function isSectionKind(value: string): value is SectionKind {
  return value === 'text' || value === 'example' || value === 'exercise' || value === 'summary'
}

/** Lesson sections as numbered cards, in `sort_order`. */
export async function LessonSections({ sections, locale, askTutorHref, className }: Props) {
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
    <div className={cn('space-y-4', className)}>
      {ordered.map((section, index) => {
        const kind: SectionKind = isSectionKind(section.type) ? section.type : 'text'
        const label = t(SECTION_KIND_LABEL_KEYS[kind])
        const heading = section.heading_km ? `${section.heading_km} · ${label}` : label

        return (
          <article
            key={section.id}
            data-section-kind={kind}
            className={cn('rounded-3xl border p-5 sm:p-6', KIND_STYLES[kind])}
          >
            <h3 className="mb-2 text-sm font-medium leading-relaxed text-info-500">
              {formatNumber(index + 1, locale)}. {heading}
            </h3>
            {kind === 'example' ? (
              <div className="rounded-xl bg-surface-raised p-4">
                <Markdown className="space-y-3 text-base leading-relaxed">{section.body_km}</Markdown>
              </div>
            ) : (
              <Markdown className="space-y-3 text-base leading-relaxed">{section.body_km}</Markdown>
            )}
            {kind === 'exercise' && askTutorHref ? (
              <Link
                href={askTutorHref(section.body_km)}
                className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                <TutorIcon size={18} />
                {t('reader.askTutor')}
              </Link>
            ) : null}
          </article>
        )
      })}
    </div>
  )
}
