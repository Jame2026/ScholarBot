/**
 * No-op token cleanup, kept for callers on the auth-failure path.
 *
 * Mini App screens authenticate with the httpOnly session cookie set by the
 * Route Handler, so no client-side token is ever held; nothing needs clearing.
 */
export function clearMemoryToken(): void {}
