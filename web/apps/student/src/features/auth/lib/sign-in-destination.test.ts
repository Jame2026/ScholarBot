import { describe, expect, it } from 'vitest'

import { adminLandingPath, signInDestination } from './sign-in-destination'

describe('signInDestination', () => {
  it('sends staff (anyone who may open the dashboard) to the admin zone', () => {
    expect(signInDestination({ permissions: ['dashboard:read', 'role:assign'] })).toBe('admin')
    expect(signInDestination({ permissions: ['dashboard:read'] })).toBe('admin')
  })

  it('keeps students, and users without permissions, in the student app', () => {
    expect(signInDestination({ permissions: ['lessons:read', 'tutor:ask'] })).toBe('student')
    expect(signInDestination({ permissions: [] })).toBe('student')
    expect(signInDestination({})).toBe('student')
  })
})

describe('adminLandingPath', () => {
  it('returns to the admin page that asked for sign-in', () => {
    expect(adminLandingPath('/admin/orders?status=paid')).toBe('/admin/orders?status=paid')
    expect(adminLandingPath('/admin')).toBe('/admin')
  })

  it('falls back to the dashboard for anything outside the admin zone', () => {
    expect(adminLandingPath(null)).toBe('/admin')
    expect(adminLandingPath('/km/lessons')).toBe('/admin')
    expect(adminLandingPath('/administrator')).toBe('/admin')
    expect(adminLandingPath('//evil.example/admin')).toBe('/admin')
    expect(adminLandingPath('https://evil.example/admin')).toBe('/admin')
  })
})
