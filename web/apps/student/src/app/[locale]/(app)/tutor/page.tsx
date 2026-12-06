import { notFound } from 'next/navigation'

import { getTutorUsage } from '@/features/progress'
import { TutorChatPanel } from '@/features/tutor'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'

interface TutorPageProps {
  readonly params: Promise<{ locale: string }>
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}

function firstParam(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value
  return first && first.length > 0 ? first : undefined
}

export default async function TutorPage({ params, searchParams }: TutorPageProps) {
  const { locale: raw } = await params
  if (!isValidLocale(raw)) {
    notFound()
  }
  const locale = enableLocale(raw)
  const query = await searchParams
  const usage = await getTutorUsage()
  const subject = firstParam(query.subject)

  return (
    <div className="flex flex-1 flex-col">
      <TutorChatPanel
        locale={locale}
        quota={{ used: usage?.used ?? 0, limit: usage?.limit ?? 0 }}
        subjectId={subject && /^\d{1,18}$/.test(subject) ? subject : undefined}
        initialQuestion={firstParam(query.q)?.slice(0, 2000)}
      />
    </div>
  )
}
