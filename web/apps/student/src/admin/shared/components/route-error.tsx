'use client';

import { useEffect } from 'react';

import { Button } from '@scholarbot/ui';

import { useLocale, useTranslate } from '@admin/i18n/locale-provider';
import { localizeErrorCode, normalizeErrorCode } from '@admin/shared/lib/errors';

export interface RouteErrorProps {
  error: Error & { digest?: string; code?: string };
  reset: () => void;
  /** Short context for the heading, e.g. the segment name. */
  fallbackTitle?: string;
}

/**
 * Shared `error.tsx` body for every route segment.
 *
 * Requirements from FRONTEND_ARCHITECTURE §10: a retry action and a friendly
 * localized message; backend `code` values are mapped to catalog keys so raw
 * backend text is never rendered. The digest is displayed (not the message) so a
 * staff member can quote a reference to engineering.
 */
export function RouteError({ error, reset, fallbackTitle }: RouteErrorProps) {
  const t = useTranslate();
  const locale = useLocale();
  const digest = error.digest;
  const backendCode = typeof error.code === 'string' ? error.code : undefined;
  const message = backendCode
    ? localizeErrorCode(locale, normalizeErrorCode(backendCode))
    : t('errors.internal_error');

  useEffect(() => {
    // Monitoring hook: the message is server-generated and contains no PII, but
    // we log only the digest and name so an error page cannot leak payloads.
    console.error('[admin] route error', { name: error.name, digest });
  }, [error.name, digest]);

  return (
    <section
      role="alert"
      aria-live="assertive"
      className="mx-auto flex max-w-xl flex-col items-start gap-3 rounded-lg border border-danger-500/30 bg-danger-container p-6"
    >
      <h2 className="text-lg font-semibold text-danger-600">
        {fallbackTitle ?? t('common.errorTitle')}
      </h2>
      <p className="text-sm leading-relaxed text-danger-600">{message}</p>
      {digest ? (
        <p className="text-xs text-danger-600">
          {t('common.errorDigest')}: <code className="admin-break-anywhere">{digest}</code>
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button onClick={reset} variant="primary" size="sm">
          {t('common.retry')}
        </Button>
      </div>
    </section>
  );
}
