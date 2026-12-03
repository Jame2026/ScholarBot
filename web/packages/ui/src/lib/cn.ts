/**
 * The single class-name helper for the design system.
 *
 * `clsx` handles conditional values and `tailwind-merge` resolves conflicting
 * utilities so a caller's `className` always wins over a component default
 * (e.g. `px-2` passed by an app overrides the component's `px-4`).
 */

import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Join conditional class names and resolve Tailwind conflicts (last wins). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
