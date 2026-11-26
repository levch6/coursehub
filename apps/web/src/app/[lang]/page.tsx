import type { CourseCard, DealsResponse } from '@coursehub/contracts';
import Link from 'next/link';
import { Suspense } from 'react';
import { CourseResults, CourseResultsSkeleton } from '@/components/course-card';
import { ArrowRightIcon } from '@/components/icons';
import { PlatformBadge } from '@/components/platform-badge';
import { PriceChart } from '@/components/price-chart';
import { PriceDenomination } from '@/components/price-denomination';
import { SearchBox } from '@/components/search-box';
import {
  getCategories,
  getCourses,
  getDeals,
  getFilters,
  getPriceHistory,
} from '@/lib/api';
import {
  categoryName,
  courseTitle,
  localePath,
  type Locale,
} from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { formatter, platformInk } from '@/lib/format';

const collections = (locale: Locale) => [
  {
    title: messages[locale].home.freeWithCertificate,
    query: 'free=true&certificate=true&sort=rating',
  },
  {
    title: messages[locale].home.inUkrainian,
    query: 'language=uk&sort=rating',
  },
];

const dropPercent = (before: number, now: number | null) =>
  now === null ? 0 : Math.max(1, Math.round((1 - now / before) * 100));

/** A failed deals request leaves the page without the block rather than without the page. */
const deals = () => getDeals().catch((): DealsResponse | null => null);

export default async function Home() {
  const locale = await getLocale();
  const t = messages[locale].home;
  const link = (path: string) => localePath(locale, path);
  return (
    <main>
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:py-16 lg:grid-cols-[1fr_24rem] lg:items-center lg:gap-16">
          <div>
            <h1 className="max-w-[16ch] text-[2.5rem] leading-[1.05] font-bold tracking-tight sm:text-6xl">
              {t.title}
            </h1>
            <Suspense
              fallback={<p className="mt-5 h-14 max-w-xl text-lg text-muted" />}
            >
              <Lead locale={locale} />
            </Suspense>
            <div className="mt-8 max-w-2xl">
              <SearchBox size="lg" />
            </div>
            <ul className="mt-4 flex flex-wrap gap-2" aria-label={t.quickLabel}>
              {t.quickQueries.map((q) => (
                <li key={q}>
                  <Link
                    href={`${link('/courses')}?q=${encodeURIComponent(q)}`}
                    className="flex h-9 items-center rounded-lg border border-border-strong bg-card px-3 text-sm transition-colors hover:border-foreground"
                  >
                    {q}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <Suspense
            fallback={
              <div className="h-80 animate-pulse rounded-[4px] bg-border/30" />
            }
          >
            <Proof locale={locale} />
          </Suspense>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4">
        <Suspense fallback={<div className="mt-12 h-28" />}>
          <Platforms locale={locale} />
        </Suspense>

        <Suspense fallback={<div className="mt-14 h-72" />}>
          <Deals locale={locale} />
        </Suspense>

        <Suspense fallback={<div className="mt-14 h-32" />}>
          <Topics locale={locale} />
        </Suspense>

        {collections(locale).map((collection) => (
          <section key={collection.title} className="mt-14">
            <Heading
              href={`${link('/courses')}?${collection.query}`}
              more={t.allCourses}
            >
              {collection.title}
            </Heading>
            <Suspense
              fallback={<CourseResultsSkeleton count={3} view="list" />}
            >
              <Collection query={collection.query} />
            </Suspense>
          </section>
        ))}
      </div>
    </main>
  );
}

function Heading({
  children,
  href,
  more,
}: {
  children: string;
  href: string;
  more: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-2xl font-bold tracking-tight">{children}</h2>
      <Link
        href={href}
        className="flex items-center gap-1 font-bold text-accent underline-offset-4 hover:underline"
      >
        {more}
        <ArrowRightIcon size={18} />
      </Link>
    </div>
  );
}

async function Lead({ locale }: { locale: Locale }) {
  const { platforms } = await getFilters();
  const total = platforms.reduce((sum, p) => sum + p.count, 0);
  return (
    <p className="mt-5 max-w-xl text-lg text-muted">
      {messages[locale].home.lead(
        formatter(locale).courses(total),
        platforms.length,
      )}
    </p>
  );
}

/**
 * The claim with its proof beside it: a real course whose price dropped, with its
 * engraved history; without a recent drop, the deepest discount a platform gives now.
 */
async function Proof({ locale }: { locale: Locale }) {
  const t = messages[locale].home;
  const f = formatter(locale);
  const data = await deals();
  const drop = data?.drops[0];
  const course: CourseCard | undefined = drop?.course ?? data?.discounts[0];
  if (!course) return null;
  const history = drop ? await getPriceHistory(course.id).catch(() => []) : [];
  return (
    <figure className="note-frame bg-card p-5 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.35)]">
      <Link
        href={localePath(locale, `/courses/${course.id}`)}
        className="block text-lg leading-snug font-bold hover:underline"
      >
        {courseTitle(course, locale)}
      </Link>
      <PlatformBadge platform={course.platform} className="mt-1" />
      <div className="mt-5 flex items-end justify-between gap-4">
        <PriceDenomination
          // the story here is our own history, not the platform's list price
          course={drop ? { ...course, listPriceUah: null } : course}
          platform={course.platform}
          locale={locale}
          size="hero"
        />
        {drop && (
          <p className="pb-2 text-right text-muted">
            {t.was} <s>{f.uah(drop.previousPriceUah)}</s>
            <span className="block text-xl font-bold text-serial">
              −{dropPercent(drop.previousPriceUah, course.priceUah)}%
            </span>
          </p>
        )}
      </div>
      {history.length > 1 && (
        <div className="mt-4 border-t border-border pt-3">
          <PriceChart
            points={history}
            height={70}
            compact
            ink={platformInk(course.platform.code)}
          />
        </div>
      )}
      <figcaption className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
        <span className="font-bold">
          {drop ? t.dropped : t.biggestDiscount}
        </span>
        <span className="text-muted">
          {drop ? f.date(drop.droppedAt) : t.byPlatform}
        </span>
      </figcaption>
    </figure>
  );
}

async function Platforms({ locale }: { locale: Locale }) {
  const { platforms } = await getFilters();
  return (
    <section className="mt-12" aria-labelledby="platforms-heading">
      <h2 id="platforms-heading" className="sr-only">
        {messages[locale].home.platforms}
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {platforms.map((p) => (
          <li key={p.code}>
            <Link
              href={`${localePath(locale, '/courses')}?platform=${p.code}`}
              className="flex h-full flex-col gap-0.5 rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-foreground"
            >
              <PlatformBadge platform={p} className="text-base" />
              <span className="text-sm text-muted tabular-nums">
                {formatter(locale).courses(p.count)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Deals({ locale }: { locale: Locale }) {
  const t = messages[locale].home;
  const f = formatter(locale);
  const data = await deals();
  if (!data) return null;
  const drops = data.drops.length > 0;
  // a drop row tells our own history; the platform's list price would be a second «before»
  const courses = drops
    ? data.drops.map((d) => ({ ...d.course, listPriceUah: null }))
    : data.discounts;
  if (courses.length === 0) return null;
  const notes = new Map(
    data.drops.map((d) => [
      d.course.id,
      t.dropNote(
        f.shortDate(d.droppedAt),
        f.uah(d.previousPriceUah),
        dropPercent(d.previousPriceUah, d.course.priceUah),
      ),
    ]),
  );
  return (
    <section className="mt-14">
      <Heading
        href={`${localePath(locale, '/courses')}?sort=price_asc`}
        more={t.byPrice}
      >
        {drops ? t.droppedRecently : t.discountsNow}
      </Heading>
      <CourseResults courses={courses} view="list" notes={notes} />
    </section>
  );
}

async function Topics({ locale }: { locale: Locale }) {
  const t = messages[locale].home;
  const topics = (await getCategories())
    .filter((c) => c.slug !== 'other' && c.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  return (
    <section className="mt-14">
      <Heading href={localePath(locale, '/categories')} more={t.allTopics}>
        {t.popularTopics}
      </Heading>
      <ul className="flex flex-wrap gap-2">
        {topics.map((topic) => (
          <li key={topic.slug}>
            <Link
              href={`${localePath(locale, '/courses')}?category=${topic.slug}`}
              className="flex h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 transition-colors hover:border-foreground"
            >
              {categoryName(topic, locale)}
              <span className="text-sm text-muted tabular-nums">
                {topic.count}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Collection({ query }: { query: string }) {
  const { items } = await getCourses(`${query}&pageSize=3`);
  return <CourseResults courses={items} view="list" />;
}
