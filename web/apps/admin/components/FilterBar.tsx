import Link from 'next/link';

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterSelect {
  name: string;
  label: string;
  /** Currently selected value; empty means "all". */
  value?: string;
  /** Localized label for the "no filter" option. */
  allLabel: string;
  options: readonly FilterOption[];
}

export interface FilterBarProps {
  /** Path the form submits to (`/users`, `/orders`, …). */
  action: string;
  q?: string;
  searchPlaceholder: string;
  searchLabel: string;
  resetLabel: string;
  selects?: readonly FilterSelect[];
  /** Values that must survive a filter change (per_page, sort, direction). */
  hidden?: Readonly<Record<string, string | undefined>>;
}

/**
 * URL-driven filter form.
 *
 * A plain GET form: filters live in `searchParams`, which the Server Component
 * page parses with Zod, so filtering works without JavaScript, is shareable, and
 * cannot drift from what the server rendered. Submitting resets to page 1
 * (no `page` field is submitted).
 */
export function FilterBar({
  action,
  q,
  searchPlaceholder,
  searchLabel,
  resetLabel,
  selects = [],
  hidden = {},
}: FilterBarProps) {
  return (
    <form
      method="get"
      action={action}
      className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-3"
      role="search"
    >
      <div className="flex min-w-56 grow flex-col gap-1">
        <label htmlFor="filter-q" className="text-xs font-medium text-slate-600">
          {searchLabel}
        </label>
        <input
          id="filter-q"
          name="q"
          type="search"
          defaultValue={q ?? ''}
          placeholder={searchPlaceholder}
          maxLength={120}
          className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400"
        />
      </div>

      {selects.map((select) => (
        <div key={select.name} className="flex min-w-40 flex-col gap-1">
          <label htmlFor={`filter-${select.name}`} className="text-xs font-medium text-slate-600">
            {select.label}
          </label>
          <select
            id={`filter-${select.name}`}
            name={select.name}
            defaultValue={select.value ?? ''}
            className="h-10 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900"
          >
            <option value="">{select.allLabel}</option>
            {select.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ))}

      {Object.entries(hidden).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          className="h-10 rounded-md bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
        >
          {searchLabel}
        </button>
        <Link
          href={action}
          className="inline-flex h-10 items-center rounded-md border border-slate-300 px-3 text-sm text-slate-700 hover:bg-slate-50"
        >
          {resetLabel}
        </Link>
      </div>
    </form>
  );
}
