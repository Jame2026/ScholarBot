import { z } from 'zod'

/**
 * An order `public_id` as the checkout poller sends it to `getOrderStatusAction`.
 *
 * The id reaches the action from the browser, so it is untrusted: it must be a short,
 * URL-safe identifier (a prefixed ULID such as `ord_01J…`) before it is used to build a
 * backend path. The api-client also encodes the segment; this rejects junk earlier.
 */
export const orderIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/)
