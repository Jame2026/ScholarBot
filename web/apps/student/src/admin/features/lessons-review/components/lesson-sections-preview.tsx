import type { AdminLessonSection } from '@scholarbot/api-client';
import { Markdown } from '@scholarbot/ui';

import type { Translate } from '@admin/i18n/messages';
import { orderSections, sectionKindLabelKey } from '../types';

export interface LessonSectionsPreviewProps {
  sections: readonly AdminLessonSection[];
  t: Translate;
}

const KIND_CLASSES: Record<string, string> = {
  text: 'bg-info-container text-info-500',
  example: 'bg-tertiary-container text-on-tertiary-container',
  exercise: 'bg-warning-container text-warning-600',
  summary: 'bg-success-container text-success-600',
};

/**
 * Khmer section preview. Bodies go through the sanitized `Markdown` wrapper,
 * never raw HTML, and are ordered by `sort_order`.
 */
export function LessonSectionsPreview({ sections, t }: LessonSectionsPreviewProps) {
  if (sections.length === 0) {
    return <p className="text-sm text-foreground-muted">{t('ui.lessons.noSections')}</p>;
  }

  return (
    <ol className="flex flex-col gap-4">
      {orderSections(sections).map((section) => (
        <li key={section.id} className="min-w-0 rounded-lg border border-border bg-surface-raised p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${KIND_CLASSES[section.type] ?? KIND_CLASSES.text}`}
            >
              {t(sectionKindLabelKey(section.type))}
            </span>
            {section.heading_km ? (
              <h3 className="min-w-0 text-base font-semibold text-foreground">{section.heading_km}</h3>
            ) : null}
          </div>
          <div className="admin-break-anywhere text-sm leading-relaxed text-foreground">
            <Markdown>{section.body_km}</Markdown>
          </div>
        </li>
      ))}
    </ol>
  );
}
