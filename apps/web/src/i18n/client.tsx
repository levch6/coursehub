'use client';

import { usePathname } from 'next/navigation';
import { createContext, useContext, type ReactNode } from 'react';
import {
  FALLBACK_LOCALE,
  localePath,
  splitLocale,
  type Locale,
} from './locales';
import { messages, type Messages } from './messages';

const LocaleContext = createContext<Locale>(FALLBACK_LOCALE);

/** Set once in the root layout: client components learn the page's language here. */
export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export const useLocale = (): Locale => useContext(LocaleContext);

export const useMessages = (): Messages => messages[useLocale()];

/** A site path in the page's language. */
export function useLocalePath(): (path: string) => string {
  const locale = useLocale();
  return (path) => localePath(locale, path);
}

/**
 * The page's path without the language prefix (`/en/courses` and `/courses` are
 * both `/courses`): the same on the server and in the browser. Never read
 * `usePathname()` directly in UI code.
 */
export function usePagePath(): string {
  return splitLocale(usePathname()).path;
}
