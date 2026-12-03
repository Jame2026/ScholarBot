'use client';

import { formatDate, formatDateTime } from '@scholarbot/utils';

import { useLocale } from '@/components/LocaleProvider';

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
 * (CONVENTIONS.md §6). Centralising the conversion here keeps a stray
 * `toLocaleString()` from leaking the browser's timezone into an audit view.
 */
export function DateTimeText({ value, dateOnly, fallback, className }: DateTimeTextProps) {
  const locale = useLocale();
  if (!value) {
    return <span className={className}>{fallback ?? '—'}</span>;
  }
  const formatted = dateOnly ? formatDate(value, locale) : formatDateTime(value, locale);
  return (
    <time className={className} dateTime={value} title={value}>
      {formatted}
    </time>
  );
}
