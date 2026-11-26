'use client';

import Form from 'next/form';
import Link from 'next/link';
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
/** shell: on the olive header; page: on the paper ground. */
type Tone = 'shell' | 'page';

const TONES: Record<Tone, { current: string; other: string }> = {
  // the current page is underlined like an engraved rule, not filled
  shell: {
    current:
      'font-bold text-shell-foreground underline decoration-2 underline-offset-[10px]',
    other: 'text-shell-muted hover:text-shell-foreground',
  },
  page: {
    current: 'bg-accent-soft font-bold text-accent',
    other: 'text-muted hover:text-foreground',
  },
};

export function NavLinks({
  items,
  tone = 'shell',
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
        className={`flex h-10 items-center rounded-lg px-3 transition-colors ${current ? TONES[tone].current : TONES[tone].other}`}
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
  if (pathname === '/' || pathname === '/courses') {
    return <div className="hidden flex-1 md:block" />;
  }
  return (
    <Form
      action={link('/courses')}
      role="search"
      className="relative hidden max-w-md flex-1 md:block"
    >
      <SearchIcon
        size={18}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-shell-muted"
      />
      <input
        type="search"
        name="q"
        placeholder={t.searchPlaceholder}
        aria-label={t.searchLabel}
        className="h-10 w-full rounded-lg border border-shell-foreground/30 bg-black/15 pr-3 pl-10 text-shell-foreground transition-colors placeholder:text-shell-muted focus:border-shell-foreground/70"
      />
    </Form>
  );
}
