'use client'

import { useTranslations } from 'next-intl'

import { Switch } from '@scholarbot/ui'

import { useLargeText } from './hooks/use-large-text'

export interface Props {
  /** Server-rendered lesson body; kept as children so section markup stays a Server Component. */
  readonly children: React.ReactNode
}

/**
 * Reading surface.
 *
 * Only the affordances are client-side: the large-text switch and the
 * localStorage-backed progress tracker. The section content itself is rendered
 * on the server and passed through as children, keeping most of the lesson out
 * of the client bundle.
 */
export function LessonReaderBody({ children }: Props) {
  const t = useTranslations('lessons.reader')
  const { largeText, toggleLargeText } = useLargeText()

  return (
    <div data-reader-root>
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-sm text-foreground-muted">{t('largeText')}</span>
        <Switch checked={largeText} onCheckedChange={toggleLargeText} name="large-text" />
      </div>
      <div className={largeText ? 'reader-large-text' : undefined}>{children}</div>
    </div>
  )
}
