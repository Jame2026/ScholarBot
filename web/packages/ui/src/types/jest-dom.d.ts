/**
 * Registers the `@testing-library/jest-dom` matchers on Vitest's `expect`.
 *
 * The package's root type entry augments Jest globals, not Vitest's, so the
 * `/vitest` entry is imported here to make `toBeInTheDocument`, `toHaveAttribute`,
 * `toBeDisabled`, and friends visible to `tsc --noEmit` in every `*.test.tsx`.
 *
 * This file only affects types; `vitest.setup.ts` performs the runtime import.
 */

import '@testing-library/jest-dom/vitest'
