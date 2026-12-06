import type { ReactNode } from 'react';

export interface DetailField {
  label: string;
  value: ReactNode;
  /** Span both columns for long values (bodies, provider references). */
  wide?: boolean;
}

export interface DetailGridProps {
  fields: readonly DetailField[];
  className?: string;
}

/**
 * Definition-list grid used by every detail page (user, order, ingestion run,
 * lesson). Semantics matter more than looks here: `<dl>` keeps label/value pairs
 * associated for screen readers, and long provider references wrap instead of
 * overflowing their column.
 */
export function DetailGrid({ fields, className }: DetailGridProps) {
  return (
    <dl className={['grid gap-x-6 gap-y-3 sm:grid-cols-2', className].filter(Boolean).join(' ')}>
      {fields.map((field) => (
        <div
          key={field.label}
          className={field.wide ? 'min-w-0 sm:col-span-2' : 'min-w-0'}
        >
          <dt className="text-xs font-medium text-foreground-muted">{field.label}</dt>
          <dd className="mt-0.5 break-words text-sm text-foreground">{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}
