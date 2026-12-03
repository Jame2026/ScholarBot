/**
 * Class-name joiner.
 *
 * This package has no dependency on `clsx`/`tailwind-merge` (they are declared
 * in `packages/ui`, which owns Tailwind-aware class merging). Rather than
 * duplicating a Tailwind conflict resolver here, this helper joins the same
 * value shapes `clsx` accepts and leaves merging to `@scholarbot/ui`'s `cn`.
 * See the run report: `clsx` and `tailwind-merge` are missing from this
 * package's manifest.
 */

/** A value accepted by {@link cn}: strings, numbers, arrays, or boolean maps. */
export type ClassValue =
  | string
  | number
  | bigint
  | null
  | undefined
  | false
  | readonly ClassValue[]
  | { readonly [key: string]: boolean | null | undefined }

function appendClass(output: string[], value: ClassValue): void {
  if (value === null || value === undefined || value === false || value === '') return

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') {
    output.push(String(value))
    return
  }

  if (Array.isArray(value)) {
    for (const entry of value) appendClass(output, entry)
    return
  }

  if (typeof value === 'object') {
    for (const [key, enabled] of Object.entries(value)) {
      if (enabled) output.push(key)
    }
  }
}

/** Join truthy class names, preserving order and dropping empties. */
export function cn(...inputs: readonly ClassValue[]): string {
  const output: string[] = []
  for (const input of inputs) appendClass(output, input)
  return output.join(' ')
}
