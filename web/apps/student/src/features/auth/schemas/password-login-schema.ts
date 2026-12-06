import { z } from 'zod'

/** Body accepted by `POST /api/auth/login`: an email or phone and a password. */
export const passwordLoginSchema = z.object({
  login: z.string().trim().min(3).max(254),
  password: z.string().min(8).max(128),
})

export type PasswordLoginInput = z.infer<typeof passwordLoginSchema>
