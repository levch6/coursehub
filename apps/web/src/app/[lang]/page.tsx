import type { Metadata } from 'next';
import type { CourseCard, DealsResponse } from '@coursehub/contracts';
import Link from '@/components/link';
import { Suspense, type ReactNode } from 'react';
import { DecodeOnFix, HeroSearch } from '@/components/home-hero';
import { ArrowRightIcon, CheckIcon, SearchIcon } from '@/components/icons';
import { Price } from '@/components/price';
import { SearchBox } from '@/components/search-box';
import { getCategories, getDeals, getDemoSearch, getFilters } from '@/lib/api';
import {
  categoryName,
  courseTitle,
  localePath,
  platformName,
  type Locale,
} from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { formatter } from '@/lib/format';
import { comparablePrice, priceView } from '@/lib/price';
import { languageAlternates } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return { alternates: languageAlternates(await getLocale(), '/') };
}

/** The real search the hero plays: a misspelling, as a visitor would type it. */
const demo = (locale: Locale) =>
  getDemoSearch(messages[locale].home.demoQuery).catch(() => null);

/** A failed request leaves a section out rather than the page. */
const deals = () => getDeals().catch((): DealsResponse | null => null);

const COLUMNS: Record<number, string> = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
};

/** Phones show two compared courses whole rather than three cut ones. */
const PHONE_HIDDEN = (column: number) =>
  column >= 2 ? 'hidden sm:table-cell' : '';

const BAR = 32;
const bar = (n: number, max: number) => {
  const filled = Math.max(1, Math.round((n / max) * BAR));
  return { filled: '#'.repeat(filled), rest: '·'.repeat(BAR - filled) };
};

export default async function Home() {
  const locale = await getLocale();
  const t = messages[locale].home;
  const link = (path: string) => localePath(locale, path);
  return (
    // what needs the API streams in and takes a script to show: without one the page is
    // its first screen and the last call, with no empty bands between (noscript:hidden)
    <main className="mx-auto max-w-7xl px-4 sm:px-6">
      <section
        className="overflow-x-clip pt-14 text-center sm:pt-20"
        aria-labelledby="hero"
      >
        <h1
          id="hero"
          className="text-[2.5rem] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-6xl lg:text-[4.5rem]"
        >
          {t.title}
        </h1>
        <Suspense
          fallback={
            <p className="mx-auto mt-5 h-14 max-w-xl noscript:hidden" />
          }
        >
          <Lead locale={locale} />
        </Suspense>
        {/* the field is on the page from the first byte and never replaced: only its caption
            and the corrected word wait for the search, so nothing typed early is lost */}
        <HeroSearch
          typed={t.demoQuery}
          fixed={demo(locale).then((r) => r?.correctedQuery ?? t.demoQuery)}
          fixedLine={
            <Suspense>
              <FixedLine locale={locale} />
            </Suspense>
          }
          pressEnter={t.pressEnter}
        />
        <ul
          className="mt-3 flex flex-wrap justify-center gap-2"
          aria-label={t.quickLabel}
        >
          {t.quickQueries.map((q) => (
            <li key={q}>
              <Link
                href={`${link('/courses')}?q=${encodeURIComponent(q)}`}
                className="flex h-8 items-center rounded-full border border-line-2 px-3 text-sm text-muted transition-colors hover:border-line-3 hover:text-foreground"
              >
                {q}
              </Link>
            </li>
          ))}
        </ul>
        <Suspense
          fallback={<div className="mt-14 h-[30rem] noscript:hidden" />}
        >
          <Preview locale={locale} />
        </Suspense>
      </section>

      <Suspense fallback={<div className="mt-36 h-96 noscript:hidden" />}>
        <Sources locale={locale} />
      </Suspense>

      <Suspense fallback={<div className="mt-36 h-96 noscript:hidden" />}>
        <Features locale={locale} />
      </Suspense>

      <Suspense fallback={<div className="mt-36 h-72 noscript:hidden" />}>
        <Topics locale={locale} />
      </Suspense>

      <section
        className="mt-36 rounded-3xl border border-line bg-[radial-gradient(60%_80%_at_50%_0%,var(--glow),transparent_70%)] px-6 py-20 text-center"
        aria-labelledby="cta"
      >
        <h2
          id="cta"
          className="text-4xl leading-[1.04] font-semibold tracking-[-0.045em] sm:text-[3.5rem]"
        >
          {t.ctaTitle}
        </h2>
        <div className="mx-auto mt-8 max-w-xl">
          <SearchBox stack />
        </div>
      </section>
    </main>
  );
}

async function Lead({ locale }: { locale: Locale }) {
  const { platforms } = await getFilters();
  const total = platforms.reduce((sum, p) => sum + p.count, 0);
  return (
    <p className="mx-auto mt-5 max-w-[54ch] text-lg text-muted">
      {messages[locale].home.lead(
        formatter(locale).courses(total),
        platforms.length,
      )}
    </p>
  );
}

/** Under the hero's field once the typo is fixed: what the search read and found. */
async function FixedLine({ locale }: { locale: Locale }) {
  const t = messages[locale].home;
  const f = formatter(locale);
  const result = await demo(locale);
  if (!result) return null;
  const typed = t.demoQuery;
  const fixed = result.correctedQuery ?? typed;
  const platforms = result.facets.platforms.filter((p) => p.count > 0).length;
  return (
    <>
      {fixed !== typed && (
        <>
          <span className="mr-2 rounded bg-foreground px-1.5 py-px font-mono text-xs text-background">
            {t.typoFixed}
          </span>
          <b className="font-medium text-foreground">{typed}</b> {t.readAs}{' '}
          <b className="font-medium text-foreground">{fixed}</b>
          {' · '}
        </>
      )}
      <Link
        href={`${localePath(locale, '/courses')}?q=${encodeURIComponent(typed)}`}
        className="underline-offset-4 hover:text-foreground hover:underline"
      >
        {t.found(f.courses(result.total), platforms)}
      </Link>
    </>
  );
}

/** The catalog at work: the demo search as the catalog shows it, in a window. */
async function Preview({ locale }: { locale: Locale }) {
  const t = messages[locale].home;
  const f = formatter(locale);
  const result = await demo(locale);
  if (!result || result.items.length === 0) return null;
  const shown = result.correctedQuery ?? t.demoQuery;
  const hits = result.facets.platforms.filter((p) => p.count > 0);
  const box = (on: boolean) => (
    <span
      className={`grid size-4 place-items-center rounded border ${on ? 'border-foreground bg-foreground text-background' : 'border-line-3'}`}
    >
      {on && <CheckIcon size={11} strokeWidth={3} />}
    </span>
  );
  return (
    <figure className="relative mx-auto mt-14 max-w-[71rem] text-left">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[-10%] -top-28 h-80 bg-[radial-gradient(50%_50%_at_50%_50%,var(--glow),transparent_70%)]"
      />
      <figcaption className="sr-only">{t.preview}</figcaption>
      <div className="relative overflow-hidden rounded-2xl border border-line-2 bg-surface shadow-[0_40px_80px_-40px_var(--shadow-deep)]">
        <div className="flex h-11 items-center gap-3 border-b border-line px-4 text-[0.8125rem] text-dim">
          <span className="flex h-7 w-full max-w-sm items-center gap-2 rounded-lg border border-line px-2.5 font-mono text-muted">
            <SearchIcon size={13} />
            {t.demoQuery}
          </span>
          <span className="hidden sm:inline">{t.sortRelevance}</span>
        </div>
        <div className="grid min-h-[28rem] md:grid-cols-[15rem_1fr]">
          <div
            aria-hidden
            className="hidden border-r border-line px-4 py-4 text-sm md:block"
          >
            <p className="mb-2 text-xs font-medium text-dim">{t.platform}</p>
            <ul className="mb-6 grid gap-0.5">
              {hits.map((p) => (
                <li
                  key={p.code}
                  className="flex h-[1.875rem] items-center gap-2.5"
                >
                  {box(true)}
                  {platformName(p, locale)}
                  <span className="ml-auto font-mono text-xs text-dim">
                    {p.count}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mb-2 text-xs font-medium text-dim">{t.price}</p>
            <ul className="grid gap-0.5 text-muted">
              {[t.free, t.withCertificate].map((label) => (
                <li
                  key={label}
                  className="flex h-[1.875rem] items-center gap-2.5"
                >
                  {box(false)}
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="flex flex-wrap items-baseline gap-x-3 border-b border-line px-5 py-3.5 text-sm">
              <b className="text-[0.9375rem] font-semibold">
                {t.resultsFor(f.courses(result.total), shown)}
              </b>
              {result.correctedQuery && (
                <span className="ml-auto text-[0.8125rem] text-dim">
                  {t.youTyped(t.demoQuery)}
                </span>
              )}
            </p>
            <DecodeOnFix>
              <ul>
                {result.items.map((course) => (
                  <li
                    key={course.id}
                    className="relative grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-5 py-3.5 transition-colors last:border-b-0 hover:bg-surface-2"
                  >
                    <div className="min-w-0" data-decode>
                      <Link
                        href={localePath(locale, `/courses/${course.id}`)}
                        className="font-medium after:absolute after:inset-0"
                      >
                        {courseTitle(course, locale)}
                      </Link>
                      <p className="mt-0.5 text-[0.8125rem] text-dim">
                        {meta(course, locale)}
                      </p>
                    </div>
                    <Price
                      course={course}
                      platform={course.platform}
                      locale={locale}
                    />
                  </li>
                ))}
              </ul>
            </DecodeOnFix>
          </div>
        </div>
      </div>
    </figure>
  );
}

const meta = (course: CourseCard, locale: Locale) => {
  const m = messages[locale];
  const f = formatter(locale);
  return [
    platformName(course.platform, locale),
    course.level && m.levels[course.level],
    course.durationHours && f.hours(course.durationHours),
  ]
    .filter(Boolean)
    .join(' · ');
};

async function Sources({ locale }: { locale: Locale }) {
  const t = messages[locale].home;
  const f = formatter(locale);
  const platforms = [...(await getFilters()).platforms].sort(
    (a, b) => b.count - a.count,
  );
  const total = platforms.reduce((sum, p) => sum + p.count, 0);
  const max = platforms[0]?.count ?? 1;
  return (
    <section
      className="mt-36 grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16"
      aria-labelledby="sources"
    >
      <div>
        <Heading id="sources">{t.sourcesTitle}</Heading>
        <p className="mt-4 max-w-[46ch] text-[1.0625rem] text-muted">
          {t.sourcesText}
        </p>
      </div>
      <table className="w-full table-fixed border-collapse text-[0.9375rem]">
        <caption className="sr-only">{t.sourcesLabel}</caption>
        <tbody>
          {platforms.map((p) => {
            const b = bar(p.count, max);
            return (
              <tr key={p.code} className="border-b border-line first:border-t">
                <th
                  scope="row"
                  className="h-12 w-32 truncate pr-4 text-left font-medium sm:w-40"
                >
                  <Link
                    href={`${localePath(locale, '/courses')}?platform=${p.code}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {platformName(p, locale)}
                  </Link>
                </th>
                <td
                  aria-hidden
                  className="w-full overflow-hidden pr-4 font-mono text-[0.8125rem] tracking-[0.02em] whitespace-nowrap"
                >
                  {b.filled}
                  <span className="text-line-3">{b.rest}</span>
                </td>
                <td className="w-14 pr-1 text-right tabular-nums sm:pr-4">
                  {f.amount(p.count)}
                </td>
                <td className="hidden w-12 text-right font-mono text-[0.8125rem] text-dim sm:table-cell">
                  {Math.round((p.count / total) * 100)}%
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

async function Features({ locale }: { locale: Locale }) {
  const t = messages[locale].home;
  const m = messages[locale];
  const f = formatter(locale);
  const [result, offers] = await Promise.all([demo(locale), deals()]);
  const items = result?.items ?? [];
  // one course of each price story the catalog tells
  const discounted = (c: CourseCard) => {
    const v = priceView(c, platformName(c.platform, locale), locale);
    return v.kind === 'amount' && v.discount > 0;
  };
  const kinds = [
    items.find(discounted) ?? offers?.discounts.find(discounted),
    items.find((c) => c.accessType === 'free_audit' || c.accessType === 'free'),
    items.find((c) => c.accessType === 'subscription'),
  ].filter((c): c is CourseCard => Boolean(c));

  const drop = offers?.drops[0];
  const mailCourse = drop?.course ?? offers?.discounts[0] ?? kinds[0];

  const rows: {
    label: string;
    value: (c: CourseCard) => string;
    score?: (c: CourseCard) => number | null;
  }[] = [
    {
      label: t.rowPrice,
      value: (c) => {
        const v = priceView(c, platformName(c.platform, locale), locale);
        return v.kind === 'amount'
          ? f.uah(v.amount)
          : v.kind === 'free'
            ? m.price.free
            : v.label;
      },
      score: (c) => {
        const p = comparablePrice(c);
        return p === null ? null : -p;
      },
    },
    {
      label: t.rowLength,
      value: (c) => (c.durationHours ? f.hours(c.durationHours) : '—'),
    },
    {
      label: t.rowLevel,
      value: (c) => (c.level ? m.levels[c.level] : '—'),
    },
    {
      label: t.rowRating,
      value: (c) => (c.rating ? f.rating(c.rating) : '—'),
      score: (c) => c.rating,
    },
  ];

  return (
    <>
      {kinds.length > 0 && (
        <Feature
          id="prices"
          framed={false}
          title={t.pricesTitle}
          text={t.pricesText}
          more={{
            href: `${localePath(locale, '/courses')}?sort=price_asc`,
            label: t.byPrice,
          }}
        >
          <div
            className={`grid gap-px overflow-hidden rounded-xl border border-line bg-line ${COLUMNS[kinds.length] ?? ''}`}
          >
            {kinds.map((c) => (
              <Link
                key={c.id}
                href={localePath(locale, `/courses/${c.id}`)}
                className="flex min-h-44 flex-col gap-1 bg-surface p-4 transition-colors hover:bg-surface-2"
              >
                <span className="text-xs text-dim">
                  {platformName(c.platform, locale)}
                </span>
                <span className="text-sm leading-snug font-medium">
                  {courseTitle(c, locale)}
                </span>
                <Price
                  course={c}
                  platform={c.platform}
                  locale={locale}
                  size="card"
                  align="start"
                  className="mt-auto pt-3"
                />
              </Link>
            ))}
          </div>
          <p className="mt-3.5 text-[0.8125rem] text-dim">{t.pricesCaption}</p>
        </Feature>
      )}

      {mailCourse && (
        <Feature
          id="alerts"
          framed={false}
          flip
          title={t.alertsTitle}
          text={t.alertsText}
          more={{
            href: localePath(locale, '/wishlist'),
            label: t.startWishlist,
          }}
        >
          <span className="mb-3 inline-block rounded-full border border-line-2 px-2 text-xs text-dim">
            {drop ? t.realDrop(f.date(drop.droppedAt)) : t.exampleEmail}
          </span>
          <div className="overflow-hidden rounded-xl border border-line-2">
            <p className="flex gap-2 border-b border-line px-4 py-3 text-[0.8125rem] text-dim">
              <b className="font-medium text-foreground">CourseHub</b>
              {t.emailSubject}
            </p>
            <div className="px-4 py-5">
              <p className="text-[1.0625rem] font-semibold">
                {courseTitle(mailCourse, locale)}
              </p>
              <p className="text-sm text-muted">
                {platformName(mailCourse.platform, locale)}
              </p>
              {mailCourse.priceUah !== null && (
                <p className="mt-3 flex items-baseline gap-2.5 tabular-nums">
                  <b className="text-[1.75rem] font-semibold tracking-[-0.03em]">
                    {f.uah(mailCourse.priceUah)}
                  </b>
                  {(drop?.previousPriceUah ?? mailCourse.listPriceUah) !==
                    null && (
                    <s className="text-dim">
                      {f.uah(
                        drop?.previousPriceUah ?? mailCourse.listPriceUah ?? 0,
                      )}
                    </s>
                  )}
                </p>
              )}
            </div>
          </div>
          <div className="mt-3.5 flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3 text-sm">
            {t.priceAlerts}
            <span
              aria-hidden
              className="flex overflow-hidden rounded-lg border border-line-2 text-[0.8125rem]"
            >
              {t.alertFrequencies.map((label, i) => (
                <span
                  key={label}
                  className={`px-2.5 py-1 ${i === 0 ? 'bg-foreground text-background' : 'text-dim'}`}
                >
                  {label}
                </span>
              ))}
            </span>
          </div>
        </Feature>
      )}

      {kinds.length > 1 && (
        <Feature
          id="compare"
          title={t.compareTitle}
          text={t.compareText}
          more={{ href: localePath(locale, '/compare'), label: t.openCompare }}
        >
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead>
              <tr>
                <td className="w-1/4" />
                {kinds.map((c, i) => (
                  <th
                    key={c.id}
                    scope="col"
                    className={`border-b border-line px-1.5 py-2.5 sm:px-2.5 text-left align-top font-medium ${PHONE_HIDDEN(i)}`}
                  >
                    {courseTitle(c, locale)}
                    <span className="block text-xs font-normal text-dim">
                      {platformName(c.platform, locale)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const scores = row.score ? kinds.map(row.score) : [];
                const known = scores.filter((s): s is number => s !== null);
                const best =
                  known.length > 1 && new Set(known).size > 1
                    ? Math.max(...known)
                    : null;
                return (
                  <tr key={row.label}>
                    <th
                      scope="row"
                      className="border-b border-line px-1.5 py-2.5 sm:px-2.5 text-left align-top font-normal text-dim"
                    >
                      {row.label}
                    </th>
                    {kinds.map((c, i) => (
                      <td
                        key={c.id}
                        className={`border-b border-line px-1.5 py-2.5 sm:px-2.5 align-top ${best !== null && scores[i] === best ? 'font-semibold' : ''} ${PHONE_HIDDEN(i)}`}
                      >
                        {row.value(c)}
                        {best !== null && scores[i] === best && (
                          <span className="mt-1 block w-fit rounded bg-foreground px-1 font-mono text-[11px] font-medium text-background sm:mt-0 sm:ml-1.5 sm:inline">
                            {t.best}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Feature>
      )}
    </>
  );
}

function Heading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="max-w-[16ch] text-[2rem] leading-[1.08] font-semibold tracking-[-0.04em] sm:text-[2.75rem]"
    >
      {children}
    </h2>
  );
}

function Feature({
  id,
  title,
  text,
  more,
  flip = false,
  framed = true,
  children,
}: {
  id: string;
  title: string;
  text: string;
  more: { href: string; label: string };
  flip?: boolean;
  /** A panel around the example; off when the example is already its own surface. */
  framed?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className="mt-36 grid items-center gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-[4.5rem]"
      aria-labelledby={id}
    >
      <div className={`min-w-0 ${flip ? 'lg:order-2' : ''}`}>
        <Heading id={id}>{title}</Heading>
        <p className="mt-4 max-w-[46ch] text-[1.0625rem] text-muted">{text}</p>
        <Link
          href={more.href}
          className="mt-5 inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
        >
          {more.label}
          <ArrowRightIcon size={16} />
        </Link>
      </div>
      <div
        className={
          framed
            ? 'min-w-0 overflow-x-auto rounded-2xl border border-line-2 bg-surface p-5 sm:p-6'
            : 'min-w-0'
        }
      >
        {children}
      </div>
    </section>
  );
}

async function Topics({ locale }: { locale: Locale }) {
  const t = messages[locale].home;
  const f = formatter(locale);
  const topics = (await getCategories())
    .filter((c) => c.slug !== 'other' && c.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  return (
    <section className="mt-36" aria-labelledby="topics">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <Heading id="topics">{t.topicsTitle}</Heading>
        <Link
          href={localePath(locale, '/categories')}
          className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
        >
          {t.allTopics}
          <ArrowRightIcon size={16} />
        </Link>
      </div>
      <ul className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
        {topics.map((topic) => (
          <li key={topic.slug} className="bg-background">
            <Link
              href={`${localePath(locale, '/courses')}?category=${topic.slug}`}
              className="flex h-full min-h-28 flex-col gap-1.5 p-5 transition-colors hover:bg-surface"
            >
              <span className="font-medium">{categoryName(topic, locale)}</span>
              <span className="mt-auto font-mono text-[0.8125rem] text-dim">
                {f.courses(topic.count)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
