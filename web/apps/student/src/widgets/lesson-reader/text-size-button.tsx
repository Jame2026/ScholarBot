'use client'

import { useTranslations } from 'next-intl'

import { TextSizeIcon } from '@/shared/components/icons'

import { useLargeText } from './hooks/use-large-text'

/** Toggles the large-text reading mode (remembered on this device). */
export function TextSizeButton() {
  const t = useTranslations('lessons.reader')
  const { largeText, toggleLargeText } = useLargeText()

  return (
    <button
      type="button"
      onClick={toggleLargeText}
      aria-pressed={largeText}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface-muted px-4 text-sm font-medium text-foreground hover:bg-surface-container aria-pressed:bg-brand-100"
    >
      <TextSizeIcon size={18} />
      {t('largeText')}
    </button>
  )
}
