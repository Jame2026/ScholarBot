'use client';

import { Badge } from '@scholarbot/ui';

import { useTranslate } from '@/i18n/locale-provider';
import { labelKeyForStatus, toneForStatus } from '@/shared/lib/status';

export interface StatusBadgeProps {
  /** Raw API status (`awaiting_payment`, `past_due`, …). */
  status: string | null | undefined;
  /** Catalog area whose `status.*` leaves hold the labels (`orders`, `users`, …). */
  area: string;
  /** Override for statuses whose label lives outside the `status.*` branch. */
  label?: string;
}

/**
 * Renders a status as a labelled, toned badge.
 *
 * Status is conveyed by text plus tone — never colour alone
 * (FRONTEND_ARCHITECTURE §12). This is a Client Component because it needs the
 * locale context; it is still presentational and safe to use from a Server
 * Component page.
 */
export function StatusBadge({ status, area, label }: StatusBadgeProps) {
  const t = useTranslate();
  const value = status ?? 'unknown';
  return <Badge variant={toneForStatus(value)}>{label ?? t(labelKeyForStatus(area, value))}</Badge>;
}
