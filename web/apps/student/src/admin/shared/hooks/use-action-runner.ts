'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';

import { useToast } from '@scholarbot/ui';

import { useTranslate } from '@admin/i18n/locale-provider';
import { requireCsrfToken } from '@admin/shared/lib/csrf-client';
import type { ActionResult } from '@admin/shared/lib/errors';

export interface ActionRunnerOptions {
  /** Localized toast title shown on success. */
  successTitle: string;
  /** Called after a successful action (defaults to `router.refresh()`). */
  onSuccess?: () => void;
}

export interface ActionRunner {
  pending: boolean;
  /**
   * Runs a Server Action with CSRF pre-check, toast feedback and refresh. The
   * double-submit token is handed to the callback so it can forward it in the
   * action payload (the server compares it with the request cookie).
   */
  run: <T>(
    action: (csrfToken: string) => Promise<ActionResult<T>>,
    options: ActionRunnerOptions,
  ) => Promise<boolean>;
}

/**
 * Shared client runner for sensitive Server Actions.
 *
 * Every dialog needs the same four behaviours: disable while pending, surface the
 * server's localized failure message, toast on success, and refresh the server
 * component data. Duplicating that in five dialogs is how they drift — one stops
 * checking the CSRF cookie, another forgets to refresh.
 */
export function useActionRunner(): ActionRunner {
  const router = useRouter();
  const { toast } = useToast();
  const t = useTranslate();
  const [pending, setPending] = useState(false);

  const run = useCallback<ActionRunner['run']>(
    async (action, options) => {
      setPending(true);
      try {
        // The Server Action re-checks the double-submit token; failing fast here
        // avoids a round trip when a stale tab lost its cookie.
        const csrfToken = requireCsrfToken();
        const result = await action(csrfToken);
        if (!result.ok) {
          toast({ title: t('common.errorTitle'), description: result.message, variant: 'danger' });
          return false;
        }
        toast({ title: options.successTitle, variant: 'success' });
        if (options.onSuccess) {
          options.onSuccess();
        } else {
          router.refresh();
        }
        return true;
      } catch (error) {
        const code = error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
        toast({
          title: t('common.errorTitle'),
          description: t(
            code === 'csrf_invalid' ? 'errors.csrf_invalid' : 'common.errorTitle',
          ),
          variant: 'danger',
        });
        return false;
      } finally {
        setPending(false);
      }
    },
    [router, t, toast],
  );

  return { pending, run };
}
