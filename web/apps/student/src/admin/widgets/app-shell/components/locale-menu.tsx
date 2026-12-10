'use client';

import { useTransition } from 'react';

import { Button, Menu, useToast } from '@scholarbot/ui';

import { useLocale, useTranslate } from '@admin/i18n/locale-provider';
import { ADMIN_LOCALES, type AdminLocale } from '@admin/i18n/routing';
import { setAdminLocaleAction } from '@admin/i18n/set-locale-action';
import { readCsrfToken } from '@admin/shared/lib/csrf-client';
import { isActionFailure } from '@admin/shared/lib/errors';

/**
 * Language picker for the back office.
 *
 * Entries show each language in its own script (`ខ្មែរ`, `English`) rather than
 * translated names, so a staff member who cannot read the current language can
 * still find their own. The choice is a cookie write, so it must go through the
 * same CSRF guard as every other mutation; the server revalidates the admin
 * layout and the transition swaps the whole tree into the new language.
 */
export function LocaleMenu() {
  const locale = useLocale();
  const t = useTranslate();
  const { toast } = useToast();
  const [pending, startTransition] = useTransition();

  function selectLocale(next: AdminLocale) {
    if (next === locale || pending) {
      return;
    }

    startTransition(async () => {
      const result = await setAdminLocaleAction({ locale: next, csrfToken: readCsrfToken() });

      if (isActionFailure(result)) {
        toast({ title: result.message, variant: 'danger' });
        return;
      }

      toast({
        title: t('common.languageChanged', { language: t(`languages.${next}`) }),
        variant: 'success',
      });
    });
  }

  return (
    <Menu
      align="end"
      triggerLabel={t('common.language')}
      trigger={
        <Button variant="ghost" size="sm" loading={pending}>
          {t(`languages.${locale}`)}
        </Button>
      }
      items={ADMIN_LOCALES.map((code) => ({
        label: t(`languages.${code}`),
        disabled: code === locale,
        onSelect: () => selectLocale(code),
      }))}
    />
  );
}
