'use client';

import Form from 'next/form';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import {
  useLocale,
  useLocalePath,
  useMessages,
  usePagePath,
} from '@/i18n/client';
import { localePath } from '@/i18n/locales';
import { SearchIcon } from './icons';

/** `href` is the logical path; the link adds the page's language prefix. */
type Item = { href: string; label: string };
/** top: the site header; page: section navigation inside a page (admin). */
type Tone = 'top' | 'page';

const TONES: Record<Tone, { current: string; other: string }> = {
  top: {
    current: 'text-foreground',
    other: 'text-muted hover:bg-surface-2 hover:text-foreground',
  },
  page: {
    current: 'bg-surface-2 font-medium text-foreground',
    other: 'text-muted hover:bg-surface-2 hover:text-foreground',
  },
};

export function NavLinks({
  items,
  tone = 'top',
  exact = false,
  static: isStatic = false,
}: {
  items: Item[];
  tone?: Tone;
  /** Only the exact path is current (sections whose paths nest). */
  exact?: boolean;
  /** The streaming fallback: the same links without the current page. */
  static?: boolean;
}) {
  return isStatic ? (
    <Links items={items} tone={tone} exact={exact} pathname="" />
  ) : (
    <CurrentLinks items={items} tone={tone} exact={exact} />
  );
}

function CurrentLinks(props: { items: Item[]; tone: Tone; exact: boolean }) {
  return <Links {...props} pathname={usePagePath()} />;
}

function Links({
  items,
  tone,
  exact,
  pathname,
}: {
  items: Item[];
  tone: Tone;
  exact: boolean;
  pathname: string;
}) {
  const locale = useLocale();
  return items.map((item) => {
    const current = exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link
        key={item.href}
        href={localePath(locale, item.href)}
        aria-current={current ? 'page' : undefined}
        className={`flex h-9 items-center rounded-lg px-2.5 transition-colors ${current ? TONES[tone].current : TONES[tone].other}`}
      >
        {item.label}
      </Link>
    );
  });
}

/** A compact search on the inner pages; the home page and the catalog have their own. */
export function HeaderSearch() {
  const pathname = usePagePath();
  const link = useLocalePath();
  const t = useMessages().nav;
  const input = useRef<HTMLInputElement>(null);
  const own = pathname === '/' || pathname === '/courses';
  // "/" focuses search, as on developer sites; never while typing in a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (
        e.key !== '/' ||
        e.metaKey ||
        e.ctrlKey ||
        el?.closest('input, textarea, select, [contenteditable]')
      )
        return;
      const target =
        document.querySelector<HTMLInputElement>('[data-search]') ??
        input.current;
      if (!target) return;
      e.preventDefault();
      target.focus();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  if (own) return <div className="hidden flex-1 md:block" />;
  return (
    <Form
      action={link('/courses')}
      role="search"
      className="relative hidden max-w-sm flex-1 md:block"
    >
      <SearchIcon
        size={15}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-dim"
      />
      <input
        ref={input}
        type="search"
        name="q"
        placeholder={t.searchPlaceholder}
        aria-label={t.searchLabel}
        className="h-9 w-full rounded-[10px] border border-line-2 bg-surface pr-9 pl-9 text-sm transition-colors placeholder:text-dim focus:border-line-3 [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-[5px] border border-line-2 px-1.5 font-mono text-[11px] text-dim">
        /
      </kbd>
    </Form>
  );
}
