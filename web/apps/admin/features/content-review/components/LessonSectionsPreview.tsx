import type { LessonSection } from '@scholarbot/api-client';

import { Badge, Card, EmptyState, Markdown } from '@scholarbot/ui';

import { getTranslator } from '@/lib/i18n';
import { orderSections, sectionKindLabelKey } from '@/features/content-review/types';

export interface LessonSectionsPreviewProps {
  sections: readonly LessonSection[];
}

/**
 * Khmer section preview for content review.
 *
 * Section bodies are Markdown from the ingestion pipeline and are rendered only
 * through `@scholarbot/ui`'s sanitized `Markdown` wrapper — never raw HTML
 * (FRONTEND_ARCHITECTURE §7/§13). Sections are ordered by `sort_order`, not by
 * array position, because the API does not promise ordering.
 */
export async function LessonSectionsPreview({ sections }: LessonSectionsPreviewProps) {
  const t = await getTranslator();

  if (sections.length === 0) {
    return (
      <Card title={t('content.detail.sections')}>
        <EmptyState title={t('content.detail.noSections')} />
      </Card>
    );
  }

  return (
    <Card title={t('content.detail.sections')}>
      <ol className="flex flex-col gap-6">
        {orderSections(sections).map((section) => (
          <li key={section.public_id} className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="neutral">{t(sectionKindLabelKey(section.kind))}</Badge>
              <h3 className="min-w-0 text-base font-semibold text-slate-900">
                {section.title_km ?? section.title_en ?? t('content.detail.noTitle')}
              </h3>
            </div>
            {section.title_en && section.title_km ? (
              <p className="mb-2 text-sm text-slate-500">{section.title_en}</p>
            ) : null}
            <div className="admin-break-anywhere rounded-md border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-800">
              <Markdown>{section.body_md}</Markdown>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
