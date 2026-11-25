'use client';

import Form from 'next/form';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SearchIcon } from './icons';

const isCurrent = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export function NavLinks({
  items,
  static: isStatic = false,
}: {
  items: Array<{ href: string; label: string }>;
  /** The streaming fallback: the same links without the current page. */
  static?: boolean;
}) {
  return isStatic ? (
    <Links items={items} pathname="" />
  ) : (
    <CurrentLinks items={items} />
  );
}

function CurrentLinks({
  items,
}: {
  items: Array<{ href: string; label: string }>;
}) {
  return <Links items={items} pathname={usePathname()} />;
}

function Links({
  items,
  pathname,
}: {
  items: Array<{ href: string; label: string }>;
  pathname: string;
}) {
  return items.map((item) => {
    const current = isCurrent(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? 'page' : undefined}
        className={`flex h-10 items-center rounded-lg px-3 transition-colors duration-150 ${current ? 'bg-shell-foreground/12 font-bold text-shell-foreground' : 'text-shell-muted hover:text-shell-foreground'}`}
      >
        {item.label}
      </Link>
    );
  });
}

/** A compact search on the inner pages; the home page and the catalog have their own. */
export function HeaderSearch() {
  const pathname = usePathname();
  if (pathname === '/' || pathname === '/courses') {
    return <div className="hidden flex-1 md:block" />;
  }
  return (
    <Form
      action="/courses"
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
        placeholder="Знайти курс"
        aria-label="Пошук курсів"
        className="h-10 w-full rounded-lg border border-shell-foreground/25 bg-shell-foreground/10 pr-3 pl-10 text-shell-foreground outline-none transition-colors placeholder:text-shell-muted focus:border-shell-foreground/70 focus:bg-shell-foreground/15"
      />
    </Form>
  );
}
