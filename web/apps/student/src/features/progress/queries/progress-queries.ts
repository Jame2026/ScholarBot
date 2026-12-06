import 'server-only'

import { cache } from 'react'

import type { ProgressSummary, UsageSummary } from '@scholarbot/api-client'

import { getUserApiClient } from '@/server/api'

/** The signed-in student's own progress; null when it cannot be read. */
export const getProgress = cache(async (): Promise<ProgressSummary | null> => {
  try {
    return await getUserApiClient().me.progress()
  } catch {
    return null
  }
})

/** Today's AI tutor quota; null when it cannot be read. */
export const getTutorUsage = cache(async (): Promise<UsageSummary | null> => {
  try {
    return await getUserApiClient().tutor.usage()
  } catch {
    return null
  }
})
