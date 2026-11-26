'use client';

import { useMessages } from '@/i18n/client';
import { MoonIcon, SunIcon } from './icons';

export const THEME_KEY = 'theme';

/**
 * Runs before the first paint (inline in <head>): a theme the visitor picked wins over the
 * system setting, so the page never flashes the other one.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

/** Flips the theme in effect (the picked one, else the system's) and remembers the choice. */
export function ThemeSwitch({ className = '' }: { className?: string }) {
  const t = useMessages().nav;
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
