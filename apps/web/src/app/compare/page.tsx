import { COMPARE_LIMIT, type ComparedCourse } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import {
  OpenStoredComparison,
  RemoveFromComparison,
  SyncCompareIds,
} from '@/components/compare-actions';
import { CourseCover } from '@/components/course-cover';
import { CheckIcon, CompareIcon, ExternalIcon } from '@/components/icons';
import { PlatformBadge } from '@/components/platform-badge';
import { PriceDenomination } from '@/components/price-denomination';
import { getCompared } from '@/lib/api';
import {
  ACCESS_LABELS,
  formatCount,
  formatDate,
  formatHours,
  formatRating,
  formatUah,
  languageLabel,
  LEVEL_LABELS,
} from '@/lib/format';
import { comparablePrice, priceView } from '@/lib/price';
import type { SearchParams } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Порівняння курсів' };

export default function ComparePage({ searchParams }: PageProps<'/compare'>) {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-4">
      <Suspense
        fallback={
          <>
            <h1 className="text-[2rem] font-bold tracking-tight">
              Порівняння курсів
            </h1>
            <div className="mt-6 h-96 animate-pulse rounded-[4px] bg-border/30" />
          </>
        }
      >
        <Comparison searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function parseIds(params: SearchParams): number[] {
  const raw = Array.isArray(params.ids)
    ? params.ids.join(',')
    : (params.ids ?? '');
  return [
    ...new Set(
      raw
        .split(',')
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  ].slice(0, COMPARE_LIMIT);
}

interface Row {
  label: string;
  /** Plain text of the value: shown, and compared to hide rows that do not differ. */
  text: (course: ComparedCourse) => string | null;
  /** A number to compare and which end wins; rows without it are not highlighted. */
  score?: (course: ComparedCourse) => number | null;
  better?: 'min' | 'max';
  /** What the highlighted value is called in this row. */
  best?: string;
}

const priceText = (c: ComparedCourse) => {
  const view = priceView(c, c.platform.name);
  if (view.kind === 'amount') return `${formatUah(view.amount)} ${view.unit}`;
  if (view.kind === 'free') return `Безкоштовно, ${view.unit}`;
  return `${view.label}, ${view.unit}`;
};

const ROWS: Row[] = [
  {
    label: 'Ціна',
    text: priceText,
    score: comparablePrice,
    better: 'min',
    best: 'найдешевше',
  },
  {
    label: 'Рейтинг',
    text: (c) => (c.rating !== null ? formatRating(c.rating) : null),
    score: (c) => c.rating,
    better: 'max',
    best: 'найвищий',
  },
  {
    label: 'Відгуків',
    text: (c) => (c.ratingsCount !== null ? formatCount(c.ratingsCount) : null),
    score: (c) => c.ratingsCount,
    better: 'max',
    best: 'найбільше',
  },
  // longer is neither better nor worse: the visitor decides
  {
    label: 'Тривалість',
    text: (c) =>
      c.durationHours !== null ? formatHours(c.durationHours) : null,
  },
  {
    label: 'Сертифікат',
    text: (c) => (c.hasCertificate ? 'Так' : 'Ні'),
  },
  { label: 'Рівень', text: (c) => (c.level ? LEVEL_LABELS[c.level] : null) },
  {
    label: 'Мова',
    text: (c) => (c.language ? languageLabel(c.language) : null),
  },
  { label: 'Доступ', text: (c) => ACCESS_LABELS[c.accessType] },
  {
    label: 'Формат',
    text: (c) =>
      c.nextStartDate
        ? `Старт ${formatDate(c.nextStartDate)}`
        : c.selfPaced
          ? 'У власному темпі'
          : null,
  },
  { label: 'Заклад', text: (c) => c.institution?.name ?? null },
];

/** Indexes of the best values; nothing when all values are equal. */
function bestOf(row: Row, courses: ComparedCourse[]): Set<number> {
  if (!row.score || courses.length < 2) return new Set();
  const scores = courses.map(row.score);
  const known = scores.filter((s): s is number => s !== null);
  if (known.length < 2 || known.every((s) => s === known[0])) return new Set();
  const target = row.better === 'min' ? Math.min(...known) : Math.max(...known);
  return new Set(scores.flatMap((s, i) => (s === target ? [i] : [])));
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 rounded-[4px] border border-dashed border-border-strong bg-card px-6 py-12 text-center">
      {children}
    </div>
  );
}

async function Comparison({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const ids = parseIds(params);
  const onlyDiff = params.diff === '1';
  const heading = (
    <h1 className="text-[2rem] font-bold tracking-tight">Порівняння курсів</h1>
  );

  if (ids.length === 0) {
    return (
      <>
        {heading}
        <Empty>
          <OpenStoredComparison />
          <CompareIcon size={28} className="mx-auto text-muted" />
          <p className="mt-3 text-lg font-bold">Ще нічого порівнювати</p>
          <p className="mx-auto mt-1 max-w-md text-muted">
            Натисніть кнопку порівняння на курсах у{' '}
            <Link href="/courses" className="text-accent underline">
              каталозі
            </Link>
            , до {COMPARE_LIMIT} курсів: ціни, рейтинг і тривалість стануть
            поруч.
          </p>
        </Empty>
      </>
    );
  }

  const courses = await getCompared(ids.join(','));
  // a shared link to courses that are gone: keep the visitor's own selection
  if (courses.length === 0) {
    return (
      <>
        {heading}
        <Empty>
          <p className="text-lg font-bold">
            Курсів із цього посилання вже немає
          </p>
          <p className="mt-1 text-muted">
            <Link href="/compare" className="text-accent underline">
              Відкрийте своє порівняння
            </Link>{' '}
            або оберіть курси в{' '}
            <Link href="/courses" className="text-accent underline">
              каталозі
            </Link>
            .
          </p>
        </Empty>
      </>
    );
  }

  const shownIds = courses.map((c) => c.id);
  const base = `/compare?ids=${shownIds.join(',')}`;
  // rows where no course has a value say nothing; with «only differences» neither do equal ones
  const rows = ROWS.filter((row) => {
    const texts = courses.map(row.text);
    if (texts.every((t) => t === null)) return false;
    return !onlyDiff || new Set(texts).size > 1;
  });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {heading}
        <nav
          aria-label="Рядки порівняння"
          className="flex rounded-lg border border-border-strong bg-card p-0.5 text-sm"
        >
          {[
            { href: base, label: 'Усі рядки', current: !onlyDiff },
            {
              href: `${base}&diff=1`,
              label: 'Лише відмінності',
              current: onlyDiff,
            },
          ].map((item) => (
            <Link
              key={item.label}
              href={item.href}
              aria-current={item.current ? 'true' : undefined}
              className={`flex h-9 items-center rounded-md px-3 transition-colors ${item.current ? 'bg-accent font-bold text-accent-foreground' : 'text-muted hover:text-foreground'}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="note-frame mt-6 overflow-x-auto bg-card">
        <SyncCompareIds ids={shownIds} />
        <table className="w-full min-w-[44rem] table-fixed border-collapse">
          <colgroup>
            <col className="w-36 sm:w-44" />
            {courses.map((course) => (
              <col key={course.id} />
            ))}
          </colgroup>
          <thead>
            <tr className="align-top">
              <td className="sticky left-0 bg-card p-4" />
              {courses.map((course) => (
                <th
                  key={course.id}
                  scope="col"
                  className="p-4 text-left font-normal"
                >
                  <CourseCover
                    src={course.imageUrl}
                    platform={course.platform}
                    sizes="280px"
                    className="mb-3 rounded-md"
                  />
                  <div className="min-h-[6.5rem]">
                    <Link
                      href={`/courses/${course.id}`}
                      className="line-clamp-3 block text-[1.0625rem] leading-snug font-bold hover:underline"
                    >
                      {course.title}
                    </Link>
                    <PlatformBadge
                      platform={course.platform}
                      className="mt-1"
                    />
                  </div>
                  <PriceDenomination
                    course={course}
                    platform={course.platform}
                    size="compact"
                    className="mt-3 min-h-[5.25rem]"
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <a
                      href={course.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-9 items-center gap-1.5 font-bold text-accent underline underline-offset-4"
                    >
                      До курсу
                      <ExternalIcon size={16} />
                      <span className="sr-only">
                        на {course.platform.name} (нова вкладка)
                      </span>
                    </a>
                    <RemoveFromComparison ids={shownIds} id={course.id} />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const best = bestOf(row, courses);
              return (
                <tr key={row.label}>
                  <th
                    scope="row"
                    className="sticky left-0 border-t border-border bg-card p-4 text-left align-top font-normal text-muted"
                  >
                    {row.label}
                  </th>
                  {courses.map((course, i) => (
                    <td
                      key={course.id}
                      className={`border-t border-border p-4 align-top ${best.has(i) ? 'bg-accent-soft' : ''}`}
                    >
                      <span className={best.has(i) ? 'font-bold' : ''}>
                        {row.text(course) ?? (
                          <span className="text-muted">—</span>
                        )}
                      </span>
                      {best.has(i) && (
                        <span className="mt-1 flex items-center gap-1 text-sm font-bold text-accent">
                          <CheckIcon size={16} />
                          {row.best}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {onlyDiff && rows.length === 0 && (
        <p className="mt-4 text-muted">
          Ці курси не відрізняються за жодним рядком.{' '}
          <Link href={base} className="text-accent underline">
            Показати всі рядки
          </Link>
        </p>
      )}
    </>
  );
}
