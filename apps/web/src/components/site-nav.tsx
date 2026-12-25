'use client';

import Link from './link';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocale, useMessages, usePagePath } from '@/i18n/client';
import { localePath } from '@/i18n/locales';
import { CloseIcon, SearchIcon } from './icons';
import { SearchBox } from './search-box';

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

/**
 * The catalog's search on the inner pages, suggestions included; the home page and
 * the catalog have their own. Phones get a button that opens the field under the
 * header.
 */
export function HeaderSearch() {
  const pathname = usePagePath();
  const t = useMessages().nav;
  const panel = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** The page it was opened on: the next page starts with the field closed. */
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;

  /** On the page before the cursor goes there: phones show the keyboard only then. */
  const focusSearch = () => {
    flushSync(() => setOpenedOn(pathname));
    document.querySelector<HTMLInputElement>('[data-search]')?.focus();
  };

  // "/" focuses search, as on developer sites; never while typing in a field
  const onSlash = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key !== '/' ||
      event.metaKey ||
      event.ctrlKey ||
      document.activeElement?.closest(
        'input, textarea, select, [contenteditable]',
      )
    )
      return;
    event.preventDefault();
    focusSearch();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onSlash(event);
    addEventListener('keydown', listener);
    return () => removeEventListener('keydown', listener);
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !button.current?.contains(target))
        setOpenedOn(null);
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [open]);

  if (pathname === '/' || pathname === '/courses') return null;
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={t.searchLabel}
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => (open ? setOpenedOn(null) : focusSearch())}
        className="order-2 -my-1 -mr-2.5 ml-auto grid size-11 place-items-center rounded-lg text-muted transition-colors hover:text-foreground sm:hidden"
      >
        {open ? <CloseIcon size={18} /> : <SearchIcon size={18} />}
      </button>
      <div
        ref={box}
        id={panel}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !open) return;
          setOpenedOn(null);
          button.current?.focus();
        }}
        className={`${open ? '' : 'hidden'} absolute inset-x-0 top-full border-b border-line bg-background px-4 py-3 sm:static sm:order-2 sm:ml-auto sm:block sm:max-w-sm sm:flex-1 sm:border-0 sm:bg-transparent sm:p-0 lg:order-none lg:ml-0`}
      >
        <SearchBox key={pathname} size="sm" />
      </div>
    </>
  );
}
