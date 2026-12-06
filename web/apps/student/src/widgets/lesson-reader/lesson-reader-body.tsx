'use client'

import { useLargeText } from './hooks/use-large-text'

export interface Props {
  readonly children: React.ReactNode
}

/** Applies the large-text reading mode to the lesson content. */
export function LessonReaderBody({ children }: Props) {
  const { largeText } = useLargeText()
  return (
    <div data-reader-root className={largeText ? 'reader-large-text' : undefined}>
      {children}
    </div>
  )
}
