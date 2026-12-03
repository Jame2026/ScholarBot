import type { IngestionRun, IngestionRunItem } from '@scholarbot/api-client';

import { Badge, Card, EmptyState } from '@scholarbot/ui';

import { StatusBadge } from '@/components/StatusBadge';
import { getTranslator } from '@/lib/i18n';
import { successRatio } from '@/features/ingestion/types';

export interface IngestionRunItemsProps {
  run: IngestionRun;
  items: readonly IngestionRunItem[];
}

/**
 * Per-document results for an ingestion run.
 *
 * Item statuses and messages are the only place ingestion failures are explained
 * (the run itself carries counters only), so failures are surfaced first and the
 * message is rendered verbatim — it is internal operator text from the parser, not
 * student-facing copy.
 */
export async function IngestionRunItems({ run, items }: IngestionRunItemsProps) {
  const t = await getTranslator();
  const ratio = successRatio(run);

  return (
    <Card title={t('ingestion.detail.items')}>
      <div className="mb-4 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>{t('ingestion.detail.itemsSucceeded')}</span>
          <span>
            {run.items_succeeded} / {run.items_total}
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={ratio === null ? 0 : Math.round(ratio * 100)}
          aria-label={t('ingestion.detail.itemsSucceeded')}
          className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className="h-full rounded-full bg-emerald-500"
            style={{ width: `${ratio === null ? 0 : Math.round(ratio * 100)}%` }}
          />
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState title={t('ingestion.detail.noItems')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse text-sm">
            <caption className="sr-only">{t('ingestion.detail.items')}</caption>
            <thead className="text-left text-xs font-medium text-slate-600">
              <tr>
                <th scope="col" className="py-2 pr-3">
                  {t('ingestion.detail.externalRef')}
                </th>
                <th scope="col" className="py-2 pr-3">
                  {t('ingestion.detail.itemStatus')}
                </th>
                <th scope="col" className="py-2 pr-3">
                  {t('ingestion.detail.error')}
                </th>
                <th scope="col" className="py-2">
                  {t('ingestion.detail.contentHash')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.public_id} className={item.status === 'failed' ? 'bg-red-50' : ''}>
                  <td className="py-2 pr-3">
                    <code className="admin-break-anywhere text-xs">{item.external_ref}</code>
                  </td>
                  <td className="py-2 pr-3">
                    <StatusBadge area="ingestion" status={item.status} />
                  </td>
                  <td className="min-w-0 py-2 pr-3">
                    {item.error ? (
                      <span className="admin-break-anywhere text-red-800">{item.error}</span>
                    ) : (
                      <span className="text-slate-400">{t('ingestion.detail.noError')}</span>
                    )}
                  </td>
                  <td className="py-2">
                    <code className="text-xs text-slate-500">
                      {item.content_hash.slice(0, 12) || t('common.none')}
                    </code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items.some((item) => item.status === 'failed') ? (
        <p className="mt-3">
          <Badge variant="danger">
            {t('ingestion.detail.itemsFailed')}: {items.filter((item) => item.status === 'failed').length}
          </Badge>
        </p>
      ) : null}
    </Card>
  );
}
