import { z } from 'zod'

/**
 * Body accepted by `POST /api/auth/telegram` (the Mini App sign-in endpoint).
 *
 * `init_data` is untrusted input: it is forwarded to the backend, which verifies
 * the Telegram signature. The route handler only enforces shape and size, so an
 * oversized payload cannot be used to exhaust the server.
 */
export const telegramAuthSchema = z.object({
  init_data: z.string().min(1, 'init_data is required').max(8192),
  start_param: z.string().max(128).optional(),
})

export type TelegramAuthInput = z.infer<typeof telegramAuthSchema>
