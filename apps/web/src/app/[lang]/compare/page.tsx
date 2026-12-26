import { COMPARE_LIMIT, type ComparedCourse } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from '@/components/link';
import { Suspense, type CSSProperties, type ReactNode } from 'react';
import {
  OpenStoredComparison,
  RemoveFromComparison,
  SyncCompareIds,
} from '@/components/compare-actions';
import { CourseCover } from '@/components/course-cover';
import { CheckIcon, CompareIcon, ExternalIcon } from '@/components/icons';
import { PlatformBadge } from '@/components/platform-badge';
import { Price } from '@/components/price';
import {
  courseTitle,
  localePath,
  platformName,
  type Locale,
} from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { getCompared } from '@/lib/api';
import { formatter } from '@/lib/format';
import { comparablePrice, pricedForPoland, priceView } from '@/lib/price';
import type { SearchParams } from '@/lib/search-params';
import { NOINDEX } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: messages[await getLocale()].comparePage.title,
    robots: NOINDEX,
  };
}

export default async function ComparePage({
  searchParams,
}: PageProps<'/[lang]/compare'>) {
  const t = messages[await getLocale()].comparePage;
  return (
    <main className="mx-auto max-w-7xl px-4 pt-10 pb-4 sm:px-6">
      <Suspense
        fallback={
          <>
            <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em] sm:text-[2.75rem]">
              {t.title}
            </h1>
            <div className="mt-8 h-96 animate-pulse rounded-2xl bg-surface-2" />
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
  /** The size drawn as an ASCII bar, against the largest in the row (or `scale`). */
  measure?: (course: ComparedCourse) => number | null;
  scale?: number;
}

function rowsFor(locale: Locale): Row[] {
  const all = messages[locale];
  const t = all.comparePage;
  const c = all.course;
  const f = formatter(locale);
  const priceText = (course: ComparedCourse) => {
    const view = priceView(
      course,
      platformName(course.platform, locale),
      locale,
    );
    if (view.kind === 'amount') return `${f.uah(view.amount)} ${view.unit}`;
    if (view.kind === 'free') return all.price.freeWithUnit(view.unit);
    return `${view.label}, ${view.unit}`;
  };
  return [
    {
      label: t.price,
      text: priceText,
      score: comparablePrice,
      better: 'min',
      best: t.cheapest,
      measure: comparablePrice,
    },
    // the price before conversion: the proof behind the hryvnias above
    {
      label: t.onPlatform,
      text: (x) => {
        if (x.priceOriginal === null || !x.currency || x.currency === 'UAH')
          return null;
        const money = f.money(x.priceOriginal, x.currency);
        return pricedForPoland(x) ? t.forPoland(money) : money;
      },
    },
    {
      label: t.discount,
      text: (x) => {
        const view = priceView(x, platformName(x.platform, locale), locale);
        return view.kind === 'amount' && view.listAmount !== null
          ? `−${view.discount}%, ${t.was(f.uah(view.listAmount))}`
          : null;
      },
    },
    {
      label: t.rating,
      text: (x) => (x.rating !== null ? f.rating(x.rating) : null),
      score: (x) => x.rating,
      better: 'max',
      best: t.highest,
      measure: (x) => x.rating,
      scale: 5,
    },
    {
      label: t.reviews,
      text: (x) => (x.ratingsCount !== null ? f.count(x.ratingsCount) : null),
      score: (x) => x.ratingsCount,
      better: 'max',
      best: t.most,
      measure: (x) => x.ratingsCount,
    },
    // longer is neither better nor worse: the visitor decides
    {
      label: c.facts.duration,
      text: (x) => (x.durationHours !== null ? f.hours(x.durationHours) : null),
      measure: (x) => x.durationHours,
    },
    {
      label: c.facts.certificate,
      text: (x) => (x.hasCertificate ? c.yes : c.no),
    },
    {
      label: c.facts.level,
      text: (x) => (x.level ? all.levels[x.level] : null),
    },
    {
      label: c.facts.language,
      text: (x) => (x.language ? f.language(x.language) : null),
    },
    { label: c.facts.access, text: (x) => all.access[x.accessType] },
    {
      label: c.facts.format,
      text: (x) =>
        x.nextStartDate
          ? c.start(f.date(x.nextStartDate))
          : x.selfPaced
            ? c.selfPaced
            : null,
    },
    { label: c.facts.institution, text: (x) => x.institution?.name ?? null },
    // platforms are not all read every night: how old each price is
    { label: t.checked, text: (x) => f.date(x.lastSeenAt) },
  ];
}

const BAR = 16;

/** Lines between the courses; on phones the first one starts at the panel's edge. */
const CELL = 'border-l border-line max-sm:nth-2:border-l-0';

/** A row's sizes as ASCII bars (# filled, · empty), or nothing for a row without sizes. */
function barsOf(row: Row, courses: ComparedCourse[]): (string | null)[] {
  if (!row.measure) return courses.map(() => null);
  const sizes = courses.map(row.measure);
  const max = row.scale ?? Math.max(0, ...sizes.map((s) => s ?? 0));
  return sizes.map((s) =>
    s === null || max === 0
      ? null
      : '#'.repeat(Math.max(s > 0 ? 1 : 0, Math.round((s / max) * BAR))),
  );
}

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
    <div className="mt-8 rounded-2xl border border-dashed border-line-3 px-6 py-14 text-center">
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
  const locale = await getLocale();
  const t = messages[locale].comparePage;
  const link = (path: string) => localePath(locale, path);
  const ids = parseIds(params);
  const onlyDiff = params.diff === '1';
  const heading = (
    <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em] sm:text-[2.75rem]">
      {t.title}
    </h1>
  );
  const lead = t.emptyLead(COMPARE_LIMIT);

  if (ids.length === 0) {
    return (
      <>
        {heading}
        <Empty>
          <OpenStoredComparison />
          <CompareIcon size={26} className="mx-auto text-dim" />
          <p className="mt-3 text-lg font-semibold">{t.empty}</p>
          <p className="mx-auto mt-1 max-w-md text-muted">
            {lead.before}
            <Link
              href={link('/courses')}
              className="text-foreground underline underline-offset-4"
            >
              {lead.link}
            </Link>
            {lead.after}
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
          <p className="text-lg font-semibold">{t.gone}</p>
          <p className="mt-1 text-muted">
            <Link
              href={link('/compare')}
              className="text-foreground underline underline-offset-4"
            >
              {t.openStored}
            </Link>
            {t.orPick}
            <Link
              href={link('/courses')}
              className="text-foreground underline underline-offset-4"
            >
              {t.catalog}
            </Link>
            .
          </p>
        </Empty>
      </>
    );
  }

  const shownIds = courses.map((c) => c.id);
  const base = `${link('/compare')}?ids=${shownIds.join(',')}`;
  // rows where no course has a value say nothing; with «only differences» neither do equal ones
  const rows = rowsFor(locale).filter((row) => {
    const texts = courses.map(row.text);
    if (texts.every((t) => t === null)) return false;
    return !onlyDiff || new Set(texts).size > 1;
  });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {heading}
        <nav
          aria-label={t.rows}
          className="flex rounded-lg border border-line-2 p-0.5 text-sm"
        >
          {[
            { href: base, label: t.allRows, current: !onlyDiff },
            {
              href: `${base}&diff=1`,
              label: t.onlyDiff,
              current: onlyDiff,
            },
          ].map((item) => (
            <Link
              key={item.label}
              href={item.href}
              aria-current={item.current ? 'true' : undefined}
              className={`flex h-8 items-center rounded-md px-3 transition-colors ${item.current ? 'bg-surface-3 font-medium text-foreground' : 'text-muted hover:text-foreground'}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="mt-3 max-w-prose text-muted">{t.lede}</p>
      {/* `relative`: texts for screen readers inside are placed by position and would
          otherwise escape this scroll and widen the page. On phones a row's name stands
          above its values, so the courses get the whole width: two fit side by side */}
      <div className="relative mt-8 overflow-x-auto rounded-2xl border border-line bg-surface">
        <SyncCompareIds ids={shownIds} />
        <table
          style={{ '--courses': courses.length } as CSSProperties}
          className="w-full min-w-[calc(var(--courses)*10.25rem)] table-fixed border-collapse sm:min-w-[calc(11rem+var(--courses)*10.5rem)]"
        >
          <colgroup>
            <col className="w-px sm:w-44" />
            {courses.map((course) => (
              <col key={course.id} />
            ))}
          </colgroup>
          <thead>
            <tr className="align-top">
              <td className="p-0 sm:sticky sm:left-0 sm:bg-surface" />
              {courses.map((course) => (
                <th
                  key={course.id}
                  scope="col"
                  className={`${CELL} p-3 text-left font-normal sm:p-4`}
                >
                  <CourseCover
                    src={course.imageUrl}
                    platform={course.platform}
                    locale={locale}
                    sizes="280px"
                    className="mb-3"
                  />
                  <div className="min-h-[5.5rem]">
                    <Link
                      href={link(`/courses/${course.id}`)}
                      className="line-clamp-3 leading-snug font-medium underline-offset-4 hover:underline"
                    >
                      {courseTitle(course, locale)}
                    </Link>
                    <p className="mt-1 text-[0.8125rem]">
                      <PlatformBadge
                        platform={course.platform}
                        locale={locale}
                      />
                    </p>
                  </div>
                  <Price
                    course={course}
                    platform={course.platform}
                    locale={locale}
                    size="card"
                    align="start"
                    className="mt-3 min-h-[3.5rem]"
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <a
                      href={course.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3 text-sm font-medium whitespace-nowrap text-background transition-colors hover:bg-primary-hover"
                    >
                      {t.toCourse}
                      <ExternalIcon size={16} />
                      <span className="sr-only">
                        {t.onPlatformNewTab(
                          platformName(course.platform, locale),
                        )}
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
              const bars = barsOf(row, courses);
              return (
                <tr key={row.label}>
                  <th
                    scope="row"
                    className="sticky left-0 border-t border-line p-0 text-left align-top font-normal text-dim sm:bg-surface sm:p-4"
                  >
                    <span className="absolute top-2 left-3 bg-surface pr-2 text-[0.8125rem] whitespace-nowrap sm:static sm:pr-0 sm:text-base sm:whitespace-normal">
                      {row.label}
                    </span>
                  </th>
                  {courses.map((course, i) => (
                    <td
                      key={course.id}
                      className={`${CELL} border-t px-3 pt-8 pb-3 align-top tabular-nums sm:p-4`}
                    >
                      <span className={best.has(i) ? 'font-semibold' : ''}>
                        {row.text(course) ?? (
                          <span className="text-dim">—</span>
                        )}
                      </span>
                      {best.has(i) && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded bg-foreground px-1.5 align-[1px] font-mono text-[11px] text-background">
                          <CheckIcon size={11} strokeWidth={3} />
                          {row.best}
                        </span>
                      )}
                      {bars[i] !== null && (
                        <span
                          aria-hidden
                          className="mt-1.5 block font-mono text-[11px] tracking-[0.02em]"
                        >
                          {bars[i]}
                          <span className="text-line-3">
                            {'·'.repeat(BAR - (bars[i]?.length ?? 0))}
                          </span>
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
        <p className="mt-4 text-dim">
          {t.noDifferences}{' '}
          <Link
            href={base}
            className="text-foreground underline underline-offset-4"
          >
            {t.showAll}
          </Link>
        </p>
      )}
    </>
  );
}
