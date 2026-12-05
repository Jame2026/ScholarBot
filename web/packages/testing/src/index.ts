/**
 * `@scholarbot/testing` — contract-checked mocks for apps, stories, and tests.
 *
 * - {@link handlers} — MSW handlers that answer with the real envelope shape.
 * - factories — typed fixture factories so mocks cannot drift from the API types.
 * - Khmer fixtures — long text, stacked diacritics, and numerals for layout tests.
 *
 * Every fixture is typed by `@scholarbot/api-client`, which is what makes a wire
 * change break the mocks at compile time (FRONTEND_ARCHITECTURE.md §14).
 */

export * from './factories'
export * from './fixtures/khmer'
export { envelope, jsonResponse, noContent, paginated, problemResponse } from './msw/envelope'
export { handlers, mockState, resetMockState, type MockFailure } from './msw/handlers'
