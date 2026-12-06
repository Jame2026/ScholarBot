import type { User } from '@scholarbot/api-client'

/** Granted to every staff role (owner, admin, support); the admin app gates on it too. */
export const STAFF_PERMISSION = 'dashboard:read'

/** The admin app is a zone served under this path of the student app. */
export const ADMIN_ZONE_PATH = '/admin'

export type SignInDestination = 'student' | 'admin'

/** Which app a signed-in user belongs in, decided by their backend permissions. */
export function signInDestination(user: Pick<User, 'permissions'>): SignInDestination {
  return user.permissions?.includes(STAFF_PERMISSION) ? 'admin' : 'student'
}

/** Where staff land after sign-in: the admin page they came from, else the dashboard. */
export function adminLandingPath(next: string | null | undefined): string {
  if (!next || next.startsWith('//')) {
    return ADMIN_ZONE_PATH
  }
  const inZone =
    next === ADMIN_ZONE_PATH ||
    next.startsWith(`${ADMIN_ZONE_PATH}/`) ||
    next.startsWith(`${ADMIN_ZONE_PATH}?`)
  return inZone ? next : ADMIN_ZONE_PATH
}
