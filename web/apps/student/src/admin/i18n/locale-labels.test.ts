import { describe, expect, it } from 'vitest';

import { translate } from '@admin/i18n/messages';
import { ADMIN_LOCALES, isAdminLocale, resolveAdminLocale } from '@admin/i18n/routing';

/**
 * The language picker labels every locale from the catalog, but `ADMIN_LOCALES`
 * and the catalog are independent: `tsc` enforces km/en key parity, not that a
 * newly added locale has an endonym. Without these tests a third locale would
 * ship a menu entry reading `languages.th`.
 */
describe('language picker labels', () => {
  it('has a non-empty endonym for every supported locale, in every UI locale', () => {
    for (const uiLocale of ADMIN_LOCALES) {
      for (const code of ADMIN_LOCALES) {
        const key = `languages.${code}`;
        const label = translate(uiLocale, key);
        // A missing key resolves to the key itself, which is what we must not ship.
        expect(label).not.toBe(key);
        expect(label.trim()).not.toBe('');
      }
    }
  });

  it('shows each language in its own script, so the catalogs agree', () => {
    expect(translate('km', 'languages.km')).toBe(translate('en', 'languages.km'));
    expect(translate('km', 'languages.en')).toBe(translate('en', 'languages.en'));
    expect(translate('en', 'languages.km')).toBe('ខ្មែរ');
    expect(translate('km', 'languages.en')).toBe('English');
  });

  it('translates the picker label and its confirmation per locale', () => {
    expect(translate('km', 'common.language')).toBe('ភាសា');
    expect(translate('en', 'common.language')).toBe('Language');
    expect(translate('en', 'common.languageChanged', { language: 'ខ្មែរ' })).toBe(
      'Language changed to ខ្មែរ.',
    );
    expect(translate('km', 'common.languageChanged', { language: 'English' })).toContain('English');
  });
});

describe('resolveAdminLocale', () => {
  it('accepts every supported locale and rejects anything else', () => {
    for (const locale of ADMIN_LOCALES) {
      expect(isAdminLocale(locale)).toBe(true);
      expect(resolveAdminLocale(locale)).toBe(locale);
    }
    // The cookie is attacker-controlled input; unknown values fall back to km.
    expect(resolveAdminLocale('th')).toBe('km');
    expect(resolveAdminLocale('')).toBe('km');
    expect(resolveAdminLocale(undefined)).toBe('km');
    expect(resolveAdminLocale('../../etc/passwd')).toBe('km');
  });
});
