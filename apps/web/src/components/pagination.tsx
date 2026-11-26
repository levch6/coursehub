import Link from 'next/link';
import { localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { catalogHref, type SearchParams } from '@/lib/search-params';
import { ArrowLeftIcon, ArrowRightIcon } from './icons';

/** Page numbers around the current one, with gaps: 1 … 4 5 [6] 7 8 … 12. */
function pages(current: number, last: number): Array<number | 'gap'> {
  const result: Array<number | 'gap'> = [];
  for (let page = 1; page <= last; page++) {
    if (page === 1 || page === last || Math.abs(page - current) <= 2) {
      result.push(page);
    } else if (result.at(-1) !== 'gap') {
      result.push('gap');
    }
  }
  return result;
}

export function Pagination({
  page,
  total,
  pageSize,
  params,
  locale,
}: {
  page: number;
  total: number;
  pageSize: number;
  params: SearchParams;
  locale: Locale;
}) {
  const t = messages[locale].pagination;
  const last = Math.ceil(total / pageSize);
  if (last <= 1) return null;
  const href = (n: number) =>
    localePath(
      locale,
      catalogHref(params, { page: n > 1 ? String(n) : undefined }),
    );
  const cell =
    'flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-3 tabular-nums transition-colors';

  return (
    <nav
      aria-label={t.label}
      className="mt-8 flex flex-wrap items-center justify-center gap-1"
    >
      {page > 1 && (
        <Link href={href(page - 1)} className={`${cell} hover:bg-surface-2`}>
          <ArrowLeftIcon size={18} />
          {t.previous}
        </Link>
      )}
      {pages(page, last).map((n, i) =>
        n === 'gap' ? (
          <span key={`gap-${i}`} className={`${cell} text-dim`}>
            …
          </span>
        ) : (
          <Link
            key={n}
            href={href(n)}
            aria-current={n === page ? 'page' : undefined}
            className={`${cell} ${n === page ? 'bg-foreground font-medium text-background' : 'hover:bg-surface-2'}`}
          >
            {n}
          </Link>
        ),
      )}
      {page < last && (
        <Link href={href(page + 1)} className={`${cell} hover:bg-surface-2`}>
          {t.next}
          <ArrowRightIcon size={18} />
        </Link>
      )}
    </nav>
  );
}
