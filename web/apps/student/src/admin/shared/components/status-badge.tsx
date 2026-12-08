'use client';

import { Badge } from '@scholarbot/ui';

import { useTranslate } from '@admin/i18n/locale-provider';
import { labelKeyForStatus, toneForStatus, type StatusTone } from '@admin/shared/lib/status';

export interface StatusBadgeProps {
  status: string | null | undefined;
  /** Catalog area for the label, e.g. `orders` → `orders.status.<status>`. */
  area: string;
  /** Overrides the catalog label. */
  label?: string;
}

const DOT_CLASSES: Record<StatusTone, string> = {
  primary: 'bg-brand-600',
  neutral: 'bg-foreground-muted',
  success: 'bg-success-500',
  warning: 'bg-warning-500',
  danger: 'bg-danger-500',
  info: 'bg-info-500',
};

/** Status pill with a coloured dot; the text label carries the meaning. */
export function StatusBadge({ status, area, label }: StatusBadgeProps) {
  const t = useTranslate();
  const value = status ?? 'unknown';
  const tone = toneForStatus(value);
  return (
    <Badge variant={tone} className="gap-1.5 px-3 py-0.5 text-xs" role="status">
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${DOT_CLASSES[tone]}`} />
      {label ?? t(labelKeyForStatus(area, value))}
    </Badge>
  );
}
