import Link from 'next/link';

import { formatInteger } from '@admin/shared/lib/format';
import type { AdminLocale } from '@admin/i18n/messages';

export type StatTone = 'default' | 'brand' | 'success' | 'warning' | 'danger';

export interface StatCardProps {
  label: string;
  /** A count (formatted for the locale), a preformatted string, or null for "unknown". */
  value: number | string | null;
  locale: AdminLocale;
  hint?: string;
  href?: string;
  /** Colour of the value; `hintTone` colours the line under it. */
  tone?: StatTone;
  hintTone?: StatTone;
  /** Render the value in the monospace face (money, durations, IDs). */
  mono?: boolean;
}

const TONE_CLASSES: Record<StatTone, string> = {
  default: 'text-foreground',
  brand: 'text-brand-600',
  success: 'text-success-500',
  warning: 'text-warning-500',
  danger: 'text-danger-500',
};

/** KPI card: label, large value, and an optional hint line. */
export function StatCard({
  label,
  value,
  locale,
  hint,
  href,
  tone = 'default',
  hintTone,
  mono = false,
}: StatCardProps) {
  const shown = value === null ? '—' : typeof value === 'number' ? formatInteger(value, locale) : value;
  const content = (
    <>
      <span className="text-xs font-medium text-foreground-muted">{label}</span>
      <span
        className={[
          'tabular-nums',
          mono ? 'font-mono text-2xl' : 'font-display text-[1.75rem] font-bold',
          TONE_CLASSES[tone],
        ].join(' ')}
      >
        {shown}
      </span>
      {hint ? (
        <span
          className={[
            'text-xs font-medium',
            hintTone ? TONE_CLASSES[hintTone] : 'text-foreground-muted',
          ].join(' ')}
        >
          {hint}
        </span>
      ) : null}
    </>
  );

  const box =
    'flex h-full min-w-0 flex-col justify-between gap-2 rounded-xl border border-border bg-surface-raised p-5 shadow-sm';

  return href ? (
    <Link href={href} className={`${box} transition-colors hover:border-brand-300`}>
      {content}
    </Link>
  ) : (
    <div className={box}>{content}</div>
  );
}
