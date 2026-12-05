import { describe, expect, it } from 'vitest'

import { queryKeys } from './query-keys'

describe('queryKeys', () => {
  it('namespaces lesson keys under a shared root for invalidation', () => {
    const list = queryKeys.lessons.list({ grade_id: 'grd_012' })
    const detail = queryKeys.lessons.detail('lsn_1')

    expect(list.slice(0, 1)).toEqual(queryKeys.lessons.all())
    expect(detail.slice(0, 1)).toEqual(queryKeys.lessons.all())
    expect(detail).toContain('lsn_1')
  })

  it('keeps filters in the key so two filter sets are separate caches', () => {
    const grade12 = queryKeys.lessons.list({ grade_id: 'grd_012' })
    const grade11 = queryKeys.lessons.list({ grade_id: 'grd_011' })

    expect(grade12).toEqual(queryKeys.lessons.list({ grade_id: 'grd_012' }))
    expect(grade12).not.toEqual(grade11)
  })

  it('namespaces every admin resource under admin', () => {
    expect(queryKeys.admin.users.list().slice(0, 2)).toEqual(['admin', 'users'])
    expect(queryKeys.admin.orders.detail('ord_1').slice(0, 2)).toEqual(['admin', 'orders'])
    expect(queryKeys.admin.auditLogs.list()).toContain('audit-logs')
  })

  it('separates orders from subscriptions and tutor usage from me', () => {
    expect(queryKeys.orders.detail('ord_1')).not.toEqual(queryKeys.subscriptions.current())
    expect(queryKeys.tutor.usage()).not.toEqual(queryKeys.me.usage())
  })
})
