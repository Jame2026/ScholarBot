import type { IngestionRunItem } from '@scholarbot/api-client';

import type { Translate } from '@admin/i18n/messages';
import { StatusBadge } from '@admin/shared/components/status-badge';

export interface IngestionRunItemsProps {
  items: IngestionRunItem[];
  t: Translate;
}

/** One row per source document: what happened to it and why. */
export function IngestionRunItems({ items, t }: IngestionRunItemsProps) {
  if (items.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-foreground-muted">{t('ui.ingestion.noItems')}</p>;
  }
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col">
            <span className="font-mono text-sm text-foreground">
              {item.source_document_id
                ? t('ui.ingestion.sourceDocument', { id: item.source_document_id })
                : `#${item.id}`}
            </span>
            {item.message ? (
              <span className="admin-break-anywhere text-xs text-foreground-muted">{item.message}</span>
            ) : null}
          </div>
          <StatusBadge area="ui" status={item.status} />
        </li>
      ))}
    </ul>
  );
}
