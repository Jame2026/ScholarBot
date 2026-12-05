import Link from 'next/link';

import { Card } from '@scholarbot/ui';

import { formatInteger } from '@/shared/lib/format';
import type { AdminLocale } from '@/i18n/messages';

export interface StatCardProps {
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
 * `formatInteger` (not the money formatter) is the correct helper.
 */
export function StatCard({ label, value, locale, hint, href }: StatCardProps) {
  const content = (
    <div className="flex flex-col gap-1">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-2xl font-semibold text-slate-900">
        {value === null ? '—' : formatInteger(value, locale)}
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
