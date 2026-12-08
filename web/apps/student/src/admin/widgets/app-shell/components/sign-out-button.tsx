'use client';

import { useState } from 'react';

import { Button, useToast } from '@scholarbot/ui';

import { useTranslate } from '@admin/i18n/locale-provider';
import { Icon } from '@admin/shared/components/icon';
import { readCsrfToken } from '@admin/shared/lib/csrf-client';
import { SHARED_LOGIN_PATH, withBasePath } from '@admin/shared/constants/routes';

/**
 * Signs the staff member out through the logout Route Handler.
 *
 * The handler clears both cookies server-side (the session cookie is httpOnly,
 * so client JS cannot and must not touch it). The button posts with the
 * double-submit CSRF token and only navigates once the cookie is gone.
 */
export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const t = useTranslate();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    try {
      const response = await fetch(withBasePath('/api/auth/logout'), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': readCsrfToken() ?? '',
        },
        body: '{}',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        toast({ title: t('common.errorTitle'), variant: 'danger' });
        return;
      }
      toast({ title: t('auth.signOutSuccess'), variant: 'success' });
      window.location.assign(SHARED_LOGIN_PATH);
    } catch {
      toast({ title: t('common.errorTitle'), variant: 'danger' });
    } finally {
      setPending(false);
    }
  }

  if (compact) {
    return (
      <Button
        variant="ghost"
        size="sm"
        loading={pending}
        onClick={handleSignOut}
        aria-label={t('common.signOut')}
        title={t('common.signOut')}
        className="px-2"
      >
        <Icon name="logout" className="size-5" />
      </Button>
    );
  }

  return (
    <Button variant="ghost" size="sm" loading={pending} onClick={handleSignOut}>
      {t('common.signOut')}
    </Button>
  );
}
