import type { UsageSummary } from '@scholarbot/api-client'

import { TutorChatPanel } from '@/features/tutor'
import { enableLocale } from '@/server/i18n'
import { getMe } from '@/server/session'
import { isValidLocale } from '@/shared/lib/locale'
import { notFound } from 'next/navigation'

interface TutorPageProps {
  readonly params: Promise<{ locale: string }>
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}

const EMPTY_USAGE: UsageSummary = {
  period_start: '',
  period_end: '',
  tutor_questions_used: 0,
  tutor_questions_limit: 0,
  lessons_read: 0,
  lessons_read_limit: 0,
}

/**
 * AI tutor screen.
 *
 * The quota shown to the student comes from `/me` usage (backend entitlements), never
 * from client-side plan logic (§9.2). The chat panel itself is a client component
 * because it streams answers over SSE; everything above it stays server-rendered.
 */
export default async function TutorPage({ params, searchParams }: TutorPageProps) {
  const { locale: raw } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const me = await getMe()
  const usage = me?.usage ?? EMPTY_USAGE
  const query = await searchParams
  const lessonParam = query.lesson
  const lessonId = typeof lessonParam === 'string' ? lessonParam : undefined

  return (
    <div className="flex min-h-[70dvh] flex-1 flex-col">
      <TutorChatPanel
        locale={locale}
        quota={{ used: usage.tutor_questions_used, limit: usage.tutor_questions_limit }}
        lessonId={lessonId}
      />
    </div>
  )
}
