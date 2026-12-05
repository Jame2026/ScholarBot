/**
 * Shared design-system hooks.
 *
 * Hooks live in `use-thing.ts` files and are re-exported from this barrel
 * (`FRONTEND_ARCHITECTURE.md` §15). There are no shared hooks yet: Base UI owns
 * component behaviour, and app hooks (Telegram, query, viewport) live with the
 * feature that needs them. The barrel exists so the first shared hook has an
 * obvious home.
 */

export {}
