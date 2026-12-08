'use client';

import { useLocale } from '@admin/i18n/locale-provider';
import { formatCalendarDate, formatCalendarDateTime, formatIsoUtc } from '@admin/shared/lib/format';

export interface DateTimeTextProps {
  /** UTC timestamp from the API (ISO 8601). Rendered in `Asia/Phnom_Penh`. */
  value: string | null | undefined;
  /** Date only (no time) when true. */
  dateOnly?: boolean;
  /** Rendered when the value is missing. */
  fallback?: string;
  className?: string;
}

/**
 * Timestamps are stored UTC and displayed in `Asia/Phnom_Penh`
 * (CONVENTIONS.md §6).
 *
 * Formatting is done with a fixed UTC+7 offset and our own month names rather than
 * `Intl`, so the server and the browser produce byte-identical output (no
 * hydration mismatch) and Khmer month names never fall back to English on a
 * browser with trimmed ICU data.
 */
export function DateTimeText({ value, dateOnly, fallback, className }: DateTimeTextProps) {
  const locale = useLocale();
  if (!value) {
    return <span className={className}>{fallback ?? '—'}</span>;
  }
  const formatted = dateOnly
    ? formatCalendarDate(value, locale)
    : formatCalendarDateTime(value, locale);
  return (
    <time className={className} dateTime={value} title={formatIsoUtc(value)}>
      {formatted}
    </time>
  );
}
