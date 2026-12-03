'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, Field, Input } from '@scholarbot/ui';

import { useTranslate } from '@/components/LocaleProvider';
import { loginSchema, type LoginFormValues, type LoginResponseBody } from '@/features/auth/schemas/loginSchema';

const LOGIN_ERROR_KEYS: Record<string, string> = {
  invalid_credentials: 'auth.invalidCredentials',
  forbidden: 'auth.forbidden',
  rate_limited: 'errors.rate_limited',
  upstream_error: 'errors.upstream_error',
  validation_error: 'errors.validation_error',
  origin_invalid: 'errors.origin_invalid',
};

export interface LoginFormProps {
  /** Same-origin path to continue to after a successful login. */
  next: string;
}

/**
 * Login form (client island).
 *
 * Posts to the login Route Handler — the only place credentials are exchanged
 * with the backend. The handler sets the httpOnly session cookie; the browser
 * never sees a token, and nothing is persisted in `localStorage`
 * (FRONTEND_ARCHITECTURE §6).
 */
export function LoginForm({ next }: LoginFormProps) {
  const t = useTranslate();
  const router = useRouter();
  const [formError, setFormError] = useState<string | undefined>();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values: LoginFormValues) {
    setFormError(undefined);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(values),
      });
      const body = (await response.json().catch(() => null)) as LoginResponseBody | null;

      if (!response.ok || !body?.ok) {
        const key = LOGIN_ERROR_KEYS[body?.code ?? ''] ?? 'errors.unknown';
        setFormError(t(key));
        return;
      }

      router.replace(body.redirectTo ?? next);
      router.refresh();
    } catch {
      setFormError(t('errors.network'));
    }
  }

  const emailError = errors.email?.message ? t(errors.email.message) : undefined;
  const passwordError = errors.password?.message ? t(errors.password.message) : undefined;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex w-full max-w-sm flex-col gap-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{t('auth.title')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('auth.subtitle')}</p>
      </div>

      {formError ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {formError}
        </p>
      ) : null}

      <Field label={t('auth.email')} error={emailError} required>
        <Input
          type="email"
          autoComplete="username"
          placeholder={t('auth.emailPlaceholder')}
          aria-invalid={emailError ? true : undefined}
          {...register('email')}
        />
      </Field>

      <Field label={t('auth.password')} error={passwordError} required>
        <Input
          type="password"
          autoComplete="current-password"
          placeholder={t('auth.passwordPlaceholder')}
          aria-invalid={passwordError ? true : undefined}
          {...register('password')}
        />
      </Field>

      <Button type="submit" loading={isSubmitting} fullWidth>
        {isSubmitting ? t('auth.submitting') : t('auth.submit')}
      </Button>
    </form>
  );
}
