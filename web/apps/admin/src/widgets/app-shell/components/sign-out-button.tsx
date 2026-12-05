'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button, useToast } from '@scholarbot/ui';

import { useTranslate } from '@/i18n/locale-provider';
import { readCsrfToken } from '@/shared/lib/csrf-client';

/**
 * Signs the staff member out through the logout Route Handler.
 *
 * The handler clears both cookies server-side (the session cookie is httpOnly,
 * so client JS cannot and must not touch it). The button posts with the
 * double-submit CSRF token and only navigates once the cookie is gone.
 */
export function SignOutButton() {
  const router = useRouter();
  const t = useTranslate();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    try {
      const response = await fetch('/api/auth/logout', {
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
      router.replace('/login');
      router.refresh();
    } catch {
      toast({ title: t('common.errorTitle'), variant: 'danger' });
    } finally {
      setPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" loading={pending} onClick={handleSignOut}>
      {t('common.signOut')}
    </Button>
  );
}
