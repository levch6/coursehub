import { COMPARE_LIMIT, type ComparedCourse } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import {
  OpenStoredComparison,
  RemoveFromComparison,
  SyncCompareIds,
} from '@/components/compare-actions';
import { CoursePrice } from '@/components/course-price';
import { PlatformBadge } from '@/components/platform-badge';
import { getCompared } from '@/lib/api';
import {
  ACCESS_LABELS,
  formatCount,
  formatDate,
  formatHours,
  formatRating,
  languageLabel,
  LEVEL_LABELS,
} from '@/lib/format';
import type { SearchParams } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Порівняння курсів' };

export default function ComparePage({ searchParams }: PageProps<'/compare'>) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Порівняння курсів</h1>
      <Suspense
        fallback={
          <div className="mt-6 h-96 animate-pulse rounded-xl bg-card" />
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

/** Free to learn counts as 0 ₴; unknown prices take no part. */
const effectivePrice = (c: ComparedCourse) =>
  c.accessType === 'free' || c.accessType === 'free_audit' ? 0 : c.priceUah;

interface Row {
  label: string;
  render: (course: ComparedCourse) => ReactNode;
  /** A number to compare and which end wins; rows without it are not highlighted. */
  score?: (course: ComparedCourse) => number | null;
  better?: 'min' | 'max';
}

const ROWS: Row[] = [
  {
    label: 'Ціна',
    render: (c) => <CoursePrice course={c} />,
    score: effectivePrice,
    better: 'min',
  },
  {
    label: 'Рейтинг',
    render: (c) => (c.rating !== null ? `★ ${formatRating(c.rating)}` : '—'),
    score: (c) => c.rating,
    better: 'max',
  },
  {
    label: 'Відгуків',
    render: (c) =>
      c.ratingsCount !== null ? formatCount(c.ratingsCount) : '—',
    score: (c) => c.ratingsCount,
    better: 'max',
  },
  {
    label: 'Тривалість',
    render: (c) =>
      c.durationHours !== null ? formatHours(c.durationHours) : '—',
    score: (c) => c.durationHours,
    better: 'min',
  },
  {
    label: 'Сертифікат',
    render: (c) => (c.hasCertificate ? 'Так' : 'Ні'),
    score: (c) => (c.hasCertificate ? 1 : 0),
    better: 'max',
  },
  { label: 'Рівень', render: (c) => (c.level ? LEVEL_LABELS[c.level] : '—') },
  {
    label: 'Мова',
    render: (c) => (c.language ? languageLabel(c.language) : '—'),
  },
  { label: 'Доступ', render: (c) => ACCESS_LABELS[c.accessType] },
  {
    label: 'Формат',
    render: (c) =>
      c.nextStartDate
        ? `Старт ${formatDate(c.nextStartDate)}`
        : c.selfPaced
          ? 'У власному темпі'
          : '—',
  },
  { label: 'Заклад', render: (c) => c.institution?.name ?? '—' },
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

async function Comparison({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const ids = parseIds(await searchParams);
  if (ids.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
        <OpenStoredComparison />
        <p className="font-medium">Ще нічого порівнювати</p>
        <p className="mt-1 text-sm text-muted">
          Натисніть «⇄ Порівняти» на картках у{' '}
          <Link href="/courses" className="text-accent hover:underline">
            каталозі
          </Link>{' '}
          (до {COMPARE_LIMIT} курсів).
        </p>
      </div>
    );
  }

  const courses = await getCompared(ids.join(','));
  // a shared link to courses that are gone: keep the visitor's own selection
  if (courses.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
        <p className="font-medium">Курсів із цього посилання вже немає</p>
        <p className="mt-1 text-sm text-muted">
          <Link href="/compare" className="text-accent hover:underline">
            Відкрийте своє порівняння
          </Link>{' '}
          або оберіть курси в{' '}
          <Link href="/courses" className="text-accent hover:underline">
            каталозі
          </Link>
          .
        </p>
      </div>
    );
  }
  const shownIds = courses.map((c) => c.id);
  return (
    <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
      <SyncCompareIds ids={shownIds} />
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border align-top">
            <th className="w-36 p-4" />
            {courses.map((course) => (
              <th key={course.id} className="p-4 text-left font-normal">
                <PlatformBadge platform={course.platform} />
                <Link
                  href={`/courses/${course.id}`}
                  className="mt-1 block font-semibold hover:text-accent"
                >
                  {course.title}
                </Link>
                <div className="mt-2">
                  <RemoveFromComparison ids={shownIds} id={course.id} />
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => {
            const best = bestOf(row, courses);
            return (
              <tr
                key={row.label}
                className="border-b border-border last:border-0"
              >
                <th
                  scope="row"
                  className="p-4 text-left font-medium text-muted"
                >
                  {row.label}
                </th>
                {courses.map((course, i) => (
                  <td
                    key={course.id}
                    className={`p-4 align-top ${best.has(i) ? 'bg-success/10' : ''}`}
                  >
                    {row.render(course)}
                    {best.has(i) && (
                      <span className="mt-1 block text-xs font-medium text-success">
                        найкраще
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
  );
}
