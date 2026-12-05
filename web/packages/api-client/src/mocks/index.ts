/**
 * `@scholarbot/api-client/mocks` — compatibility shim.
 *
 * The MSW handlers and fixtures moved to `@scholarbot/testing` (a package that
 * exists so every app and story shares one contract-checked mock surface). This
 * entry re-exports them so existing imports of `@scholarbot/api-client/mocks`
 * keep working; new code should import `@scholarbot/testing` directly.
 */

export * from '@scholarbot/testing'
