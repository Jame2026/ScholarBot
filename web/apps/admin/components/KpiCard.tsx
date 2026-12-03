import Link from 'next/link';

import { formatNumber } from '@scholarbot/utils';

import { Card } from '@scholarbot/ui';

import type { AdminLocale } from '@/lib/messages';

export interface KpiCardProps {
  label: string;
  value: number | null;
  locale: AdminLocale;
  /** Explains how the number was derived (e.g. API total). */
  hint?: string;
  /** Renders the number as a link to the filtered list. */
  href?: string;
}

/**
 * Overview KPI tile. Counts are integers from the API's pagination meta, so
 * `formatNumber` (not `formatMoney`) is the correct formatter.
 */
export function KpiCard({ label, value, locale, hint, href }: KpiCardProps) {
  const content = (
    <div className="flex flex-col gap-1">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-2xl font-semibold text-slate-900">
        {value === null ? '—' : formatNumber(value, locale)}
      </span>
      {hint ? <span className="text-xs text-slate-400">{hint}</span> : null}
    </div>
  );

  return (
    <Card className="min-w-0">
      {href ? (
        <Link href={href} className="block rounded-md focus-visible:outline-blue-600">
          {content}
        </Link>
      ) : (
        content
      )}
    </Card>
  );
}
