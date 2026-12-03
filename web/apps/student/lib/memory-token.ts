/**
 * In-memory client token holder.
 *
 * Mini App screens authenticate with the httpOnly session cookie set by the
 * Route Handler, so the app itself never needs to persist a token. Some client
 * calls (SSE) attach an `Authorization` header, and those use the value kept
 * here.
 *
 * Rules enforced by construction: this module has no storage access at all, so
 * a token cannot leak into `localStorage`/`sessionStorage`. A page reload drops
 * it, and the Mini App re-authenticates from `initData` instead.
 */

let memoryToken: string | null = null

/** Stores the token for the current document only. */
export function setMemoryToken(token: string | null): void {
  memoryToken = token && token.length > 0 ? token : null
}

/** Returns the in-memory token, if any. */
export function getMemoryToken(): string | null {
  return memoryToken
}

/** Clears the token (logout, auth failure). */
export function clearMemoryToken(): void {
  memoryToken = null
}

/** True when a token is currently held in memory. */
export function hasMemoryToken(): boolean {
  return memoryToken !== null
}
