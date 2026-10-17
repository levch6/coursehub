import Link from 'next/link';
import { catalogHref, type SearchParams } from '@/lib/search-params';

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
}: {
  page: number;
  total: number;
  pageSize: number;
  params: SearchParams;
}) {
  const last = Math.ceil(total / pageSize);
  if (last <= 1) return null;
  const href = (n: number) =>
    catalogHref(params, { page: n > 1 ? String(n) : undefined });
  const cell =
    'flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm';

  return (
    <nav
      aria-label="Сторінки"
      className="mt-8 flex flex-wrap items-center gap-1"
    >
      {page > 1 && (
        <Link href={href(page - 1)} className={`${cell} hover:bg-card`}>
          ← Назад
        </Link>
      )}
      {pages(page, last).map((n, i) =>
        n === 'gap' ? (
          <span key={`gap-${i}`} className={`${cell} text-muted`}>
            …
          </span>
        ) : (
          <Link
            key={n}
            href={href(n)}
            aria-current={n === page ? 'page' : undefined}
            className={`${cell} ${n === page ? 'bg-accent text-accent-foreground' : 'hover:bg-card'}`}
          >
            {n}
          </Link>
        ),
      )}
      {page < last && (
        <Link href={href(page + 1)} className={`${cell} hover:bg-card`}>
          Далі →
        </Link>
      )}
    </nav>
  );
}
