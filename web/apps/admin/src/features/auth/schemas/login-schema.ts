import { z } from 'zod';

/**
 * Login form schema.
 *
 * Shared by the client form (React Hook Form resolver) and the login Route
 * Handler, so the browser and the server validate the exact same shape. The
 * server never trusts the client copy: the handler re-parses with this schema.
 *
 * Messages are catalog keys, not English text, so the form can localize them.
 */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'validation.required')
    .max(254, 'validation.maxLength')
    .email('validation.email'),
  password: z.string().min(1, 'validation.required').max(200, 'validation.maxLength'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

/** Response body of `POST /api/auth/login` (success and failure). */
export interface LoginResponseBody {
  ok: boolean;
  /** Machine-readable failure code, mapped to a catalog key by the form. */
  code?: string;
  /** Localized message produced server-side. */
  message?: string;
  /** Where to go after login (`next` search param, same-origin only). */
  redirectTo?: string;
}
