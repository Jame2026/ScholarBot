import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  description?: string;
  /** Buttons/actions aligned to the end of the header. */
  actions?: ReactNode;
  /** Breadcrumb-style context line, e.g. the parent list. */
  breadcrumb?: ReactNode;
}

/** Consistent page title block above every table and detail page. */
export function PageHeader({ title, description, actions, breadcrumb }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        {breadcrumb ? <div className="mb-1 text-sm text-slate-500">{breadcrumb}</div> : null}
        <h1 className="truncate text-2xl font-semibold leading-snug text-slate-900">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
