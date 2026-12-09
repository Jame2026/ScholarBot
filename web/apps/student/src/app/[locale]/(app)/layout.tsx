import { redirect } from 'next/navigation'

import { dehydrate } from '@tanstack/react-query'

import { queryKeys } from '@scholarbot/api-client'
import { getGrades } from '@/features/lessons'
import { getTutorUsage } from '@/features/progress'
import { QueryProvider } from '@/providers/query-provider'
import { createQueryClient } from '@/shared/lib/query-client'
import { enableLocale } from '@/server/i18n'
import { getMe } from '@/server/session'
import { AppShell } from '@/widgets/app-shell'

interface AppLayoutProps {
  readonly children: React.ReactNode
  readonly params: Promise<{ locale: string }>
}

/** Signed-in student area: gate on the session, then render the shell. */
export default async function AppLayout({ children, params }: AppLayoutProps) {
  const { locale: raw } = await params
  const locale = enableLocale(raw)

  const me = await getMe()
  if (!me) {
    redirect(`/${locale}/login?authRequired=1`)
  }

  const [grades, usage] = await Promise.all([getGrades().catch(() => []), getTutorUsage()])
  const grade = grades.find((item) => item.id === me.grade_id) ?? null

  // Prime the shared client cache with global data so client hooks (useMe,
  // useGrades, useUsage) read from cache instead of refetching on hydration.
  const queryClient = createQueryClient()
  queryClient.setQueryData(queryKeys.me.detail(), me)
  queryClient.setQueryData(queryKeys.lessons.grades(), grades)
  if (usage) {
    queryClient.setQueryData(queryKeys.me.usage(), usage)
  }
  const dehydratedState = dehydrate(queryClient)

  return (
    <QueryProvider dehydratedState={dehydratedState}>
      <AppShell locale={locale} me={me} grade={grade} usage={usage}>
        {children}
      </AppShell>
    </QueryProvider>
  )
}
