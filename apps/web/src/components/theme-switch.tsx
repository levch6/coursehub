'use client';

import { useLayoutEffect } from 'react';
import { useMessages } from '@/i18n/client';
import { MoonIcon, SunIcon } from './icons';

export const THEME_KEY = 'theme';

/** A theme the visitor picked wins over the system setting. */
const THEME_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

const storedTheme = () => {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
};

/**
 * The theme script, in <head>: it runs while the document is parsed, so the page never
 * flashes the other theme. Rendered as JavaScript on the server and as inert text in the
 * browser, where React would not run it anyway (and warns about scripts it renders).
 */
export function ThemeScript() {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  );
}

/** Flips the theme in effect (the picked one, else the system's) and remembers the choice. */
export function ThemeSwitch({ className = '' }: { className?: string }) {
  const t = useMessages().nav;
  // the attribute the script set can be reset when React remounts <html> (development
  // Strict Mode): apply the stored choice again before paint; a no-op in production
  useLayoutEffect(() => {
    const theme = storedTheme();
    if (theme) document.documentElement.dataset.theme = theme;
  }, []);
  return (
    <button
      type="button"
      aria-label={t.theme}
      title={t.theme}
      onClick={() => {
        const root = document.documentElement;
        const current =
          root.dataset.theme ??
          (matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light');
        const next = current === 'dark' ? 'light' : 'dark';
        root.dataset.theme = next;
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch {
          // private mode: the choice lasts for this page only
        }
        dispatchEvent(new Event('themechange'));
      }}
      className={className}
    >
      <MoonIcon size={16} className="theme-moon" />
      <SunIcon size={16} className="theme-sun" />
    </button>
  );
}
