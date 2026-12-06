import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
}

/** Consistent page title block above every table and detail page. */
export function PageHeader({ title, description, actions, breadcrumb }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        {breadcrumb ? <div className="text-sm text-foreground-muted">{breadcrumb}</div> : null}
        <h1 className="font-display text-3xl font-bold text-foreground lg:text-[2.5rem]">{title}</h1>
        {description ? (
          <p className="max-w-3xl text-sm text-foreground-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}
