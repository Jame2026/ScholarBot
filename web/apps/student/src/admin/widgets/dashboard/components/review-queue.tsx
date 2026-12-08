import Link from 'next/link';

import type { AdminLesson } from '@scholarbot/api-client';
import { Button } from '@scholarbot/ui';

import type { Translate } from '@admin/i18n/messages';
import { Panel } from '@admin/shared/components/panel';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';

export function ReviewQueue({ lessons, t }: { lessons: AdminLesson[]; t: Translate }) {
  return (
    <Panel
      flush
      title={t('ui.dashboard.queueTitle')}
      action={
        <Link
          href={`${ADMIN_ROUTES.lessonsReview}?status=draft`}
          className="text-sm font-semibold text-brand-600 hover:underline"
        >
          {t('ui.dashboard.viewAll')}
        </Link>
      }
    >
      {lessons.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-foreground-muted">
          {t('ui.dashboard.queueEmpty')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-surface-muted text-xs text-foreground-muted">
              <tr>
                <th scope="col" className="px-5 py-3 text-start font-medium">
                  {t('ui.dashboard.lesson')}
                </th>
                <th scope="col" className="px-5 py-3 text-start font-medium">
                  {t('common.status')}
                </th>
                <th scope="col" className="px-5 py-3 text-end font-medium">
                  <span className="sr-only">{t('common.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lessons.map((lesson) => (
                <tr key={lesson.id} className="hover:bg-surface-muted">
                  <td className="px-5 py-3">
                    <div className="font-semibold text-foreground">{lesson.title_km}</div>
                    <div className="font-mono text-xs text-foreground-muted">
                      {t('ui.dashboard.lessonMeta', {
                        number: lesson.number,
                        chapter: lesson.chapter_id,
                      })}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge area="ui" status={lesson.status} />
                  </td>
                  <td className="px-5 py-3 text-end">
                    <Button
                      size="sm"
                      variant="secondary"
                      nativeButton={false}
                      render={
                        <Link
                          href={`${ADMIN_ROUTES.lessonsReview}?status=draft&lesson=${encodeURIComponent(lesson.id)}`}
                        />
                      }
                    >
                      {t('ui.dashboard.review')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
