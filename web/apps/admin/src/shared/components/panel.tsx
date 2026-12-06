import type { ReactNode } from 'react';

export interface PanelProps {
  title: ReactNode;
  /** Right side of the header: a badge, a link or a button. */
  action?: ReactNode;
  children: ReactNode;
  /** Drop body padding for edge-to-edge tables. */
  flush?: boolean;
  className?: string;
}

/** Titled surface used for every dashboard section and side panel. */
export function Panel({ title, action, children, flush = false, className }: PanelProps) {
  return (
    <section
      className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface-raised shadow-sm ${className ?? ''}`}
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </header>
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </section>
  );
}
