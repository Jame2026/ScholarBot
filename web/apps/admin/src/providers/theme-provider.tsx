'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Theme provider.
 *
 * The back office is a light, desktop-first surface today, so this provider does
 * one job: expose the resolved theme and let a future dark mode flip it without
 * every component reaching for `window.matchMedia`. It follows the system
 * preference when the staff member has not chosen explicitly, and never touches
 * `localStorage` — the choice is a presentation preference, not a token, but it
 * still stays in memory for the session to keep server and client output
 * identical on first paint.
 */

export type AdminTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: AdminTheme;
  setTheme: (theme: AdminTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  /** Server-resolved default so the first client render matches the HTML. */
  defaultTheme?: AdminTheme;
  children: ReactNode;
}

export function ThemeProvider({ defaultTheme = 'light', children }: ThemeProviderProps) {
  const [theme, setTheme] = useState<AdminTheme>(defaultTheme);

  useEffect(() => {
    // Reflect the active theme on the document so Base UI popups (portalled to
    // <body>) and the `color-scheme` CSS property stay in sync with the app shell.
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme: (next) => setTheme(next) }),
    [theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): AdminTheme {
  return useContext(ThemeContext)?.theme ?? 'light';
}

/** Toggle helper used by the top bar; a no-op outside a provider. */
export function useThemeToggle(): () => void {
  const context = useContext(ThemeContext);
  return useCallback(() => {
    context?.setTheme(context.theme === 'dark' ? 'light' : 'dark');
  }, [context]);
}
