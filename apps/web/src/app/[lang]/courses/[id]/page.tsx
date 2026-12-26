import type { CourseDetail, PricePoint } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from '@/components/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SimulatePriceDrop } from '@/components/admin/simulate-price-drop';
import { CompareToggle } from '@/components/compare';
import { CourseCover } from '@/components/course-cover';
import { CourseResults } from '@/components/course-card';
import { AlertIcon, ExternalIcon, GlobeIcon } from '@/components/icons';
import { PlatformBadge } from '@/components/platform-badge';
import { PriceChart } from '@/components/price-chart';
import { Price } from '@/components/price';
import { Rating } from '@/components/rating';
import { WishlistButton } from '@/components/wishlist-button';
import {
  categoryName,
  courseTitle,
  localePath,
  platformName,
  type Locale,
} from '@/i18n/locales';
import { messages, type Messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { getCourse, getPriceHistory } from '@/lib/api';
import { courseJsonLd, jsonLdScript } from '@/lib/course-json-ld';
import { formatter } from '@/lib/format';
import { pricedForPoland } from '@/lib/price';
import { getViewer } from '@/lib/session';
import { languageAlternates, openGraph, snippet } from '@/lib/seo';

/** Descriptions longer than this fold behind «Читати далі». */
const LONG_DESCRIPTION = 520;

async function loadCourse(params: Promise<{ id: string }>, locale: Locale) {
  const { id } = await params;
  return /^\d+$/.test(id) ? getCourse(Number(id), locale) : null;
}

export async function generateMetadata({
  params,
}: PageProps<'/[lang]/courses/[id]'>): Promise<Metadata> {
  const locale = await getLocale();
  const course = await loadCourse(params, locale);
  return course
    ? {
        title: courseTitle(course, locale),
        description: snippet(
          course.descriptionTranslation?.text ?? course.description,
        ),
        alternates: languageAlternates(locale, `/courses/${course.id}`),
        openGraph: openGraph(locale, course.imageUrl),
      }
    : { title: messages[locale].course.notFound };
}

/** Rendered whole before the response starts, so the page works without JavaScript (see the catalog). */
export const instant = false;

export default function CoursePage({
  params,
}: PageProps<'/[lang]/courses/[id]'>) {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-4 sm:px-6">
      <Course params={params} />
    </main>
  );
}

async function Course({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const t = messages[locale];
  const f = formatter(locale);
  const link = (path: string) => localePath(locale, path);
  // requested together with the course instead of after it; a missing history is an empty chart
  const history = /^\d+$/.test(id)
    ? getPriceHistory(Number(id)).catch(() => [])
    : Promise.resolve([]);
  const course = await loadCourse(params, locale);
  if (!course) notFound();
  const pill =
    'flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[0.8125rem] text-muted';

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(courseJsonLd(course)) }}
      />
      <nav
        aria-label={t.course.breadcrumbs}
        className="text-[0.8125rem] text-dim"
      >
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link
              href={link('/courses')}
              className="hover:text-foreground hover:underline"
            >
              {t.nav.catalog}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link
              href={`${link('/courses')}?platform=${course.platform.code}`}
              className="hover:text-foreground hover:underline"
            >
              {platformName(course.platform, locale)}
            </Link>
          </li>
        </ol>
      </nav>

      {/* phones read top to bottom: the title, then the price and the way to the course,
          then the details; wide screens keep the price panel beside the text */}
      <div className="mt-5 grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_23rem] lg:grid-rows-[auto_1fr]">
        <header className="min-w-0 lg:col-start-1">
          <h1 className="text-[2rem] leading-[1.08] font-semibold tracking-[-0.04em] sm:text-[2.75rem]">
            {courseTitle(course, locale)}
          </h1>
          {locale === 'en' && course.titleEn && (
            <p className="mt-2 text-sm text-dim">
              {t.course.originalTitle}{' '}
              <span lang="uk" className="text-foreground">
                {course.title}
              </span>
            </p>
          )}
          <p className="mt-3 flex flex-wrap items-center gap-x-2 text-muted">
            <PlatformBadge
              platform={course.platform}
              locale={locale}
              className="text-foreground"
            />
            {course.institution && (
              <Link
                href={`${link('/courses')}?institution=${course.institution.slug}`}
                className="underline decoration-line-3 underline-offset-4 hover:text-foreground hover:decoration-foreground"
              >
                {course.institution.name}
              </Link>
            )}
          </p>
          <ul className="mt-5 flex flex-wrap gap-2">
            <li className={pill}>
              <Rating
                rating={course.rating}
                count={course.ratingsCount}
                locale={locale}
              />
            </li>
            {course.level && <li className={pill}>{t.levels[course.level]}</li>}
            {course.durationHours !== null && (
              <li className={pill}>{f.hours(course.durationHours)}</li>
            )}
            {course.language && (
              <li className={pill}>
                <GlobeIcon size={14} />
                {f.language(course.language)}
              </li>
            )}
            {course.hasCertificate && (
              <li className={pill}>{t.course.facts.certificate}</li>
            )}
          </ul>
          {course.stale && (
            <p className="mt-5 flex gap-3 rounded-xl border border-line-2 bg-surface px-4 py-3">
              <AlertIcon size={20} className="mt-0.5 shrink-0" />
              <span>
                {t.course.stale(
                  platformName(course.platform, locale),
                  f.date(course.lastSeenAt),
                )}
              </span>
            </p>
          )}
        </header>

        <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Sidebar
            course={course}
            viewer={await getViewer()}
            locale={locale}
            t={t}
          />
        </aside>

        <article className="min-w-0 lg:col-start-1 [&>section:first-child]:mt-0">
          {course.description && (
            <Section title={t.course.about}>
              {course.descriptionTranslation ? (
                <>
                  <Description
                    text={course.descriptionTranslation.text}
                    lang={course.descriptionTranslation.lang}
                    t={t}
                  />
                  <details className="mt-3 max-w-[68ch] text-sm">
                    <summary className="cursor-pointer text-dim underline underline-offset-4 hover:text-foreground">
                      {t.course.machineTranslation}
                    </summary>
                    <p
                      lang={course.language ?? undefined}
                      className="mt-2 leading-relaxed"
                    >
                      {course.description}
                    </p>
                  </details>
                </>
              ) : (
                <Description
                  text={course.description}
                  lang={course.language ?? undefined}
                  t={t}
                />
              )}
            </Section>
          )}

          <History course={course} history={history} locale={locale} />

          {course.syllabus.length > 0 && (
            <Section title={t.course.syllabus}>
              <ol
                lang={course.language ?? undefined}
                className="max-w-[68ch] divide-y divide-line border-y border-line"
              >
                {course.syllabus.map((module, i) => (
                  <li key={module} className="flex gap-4 py-3">
                    <span className="w-6 shrink-0 pt-0.5 font-mono text-xs text-dim tabular-nums">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {module}
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {course.instructors.length > 0 && (
            <Section title={t.course.instructors}>
              <ul className="flex flex-wrap gap-2.5">
                {course.instructors.map((name) => (
                  <li
                    key={name}
                    className="flex items-center gap-2.5 rounded-xl border border-line py-1.5 pr-3.5 pl-1.5 text-[0.9375rem]"
                  >
                    <span
                      aria-hidden
                      className="grid size-7 place-items-center rounded-full bg-surface-3 font-mono text-[11px] text-muted"
                    >
                      {name
                        .split(/\s+/)
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join('')}
                    </span>
                    {name}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {course.categories.length > 0 && (
            <Section title={t.course.topics}>
              <ul className="flex flex-wrap gap-2">
                {course.categories.map((category) => (
                  <li key={category.slug}>
                    <Link
                      href={`${link('/courses')}?category=${category.slug}`}
                      className="flex h-8 items-center rounded-full border border-line-2 px-3 text-sm text-muted transition-colors hover:border-line-3 hover:text-foreground"
                    >
                      {categoryName(category, locale)}
                    </Link>
                  </li>
                ))}
              </ul>
              {course.sourceCategories.length > 0 && (
                <p className="mt-2.5 text-sm text-dim">
                  {t.course.onPlatform(platformName(course.platform, locale))}
                  {course.sourceCategories.join(', ')}
                </p>
              )}
            </Section>
          )}
        </article>
      </div>

      {course.alsoOn.length > 0 && (
        <section className="mt-24">
          <h2 className="text-[1.75rem] font-semibold tracking-[-0.035em]">
            {t.course.alsoOn}
          </h2>
          <p className="mt-1 mb-5 text-muted">{t.course.alsoOnLead}</p>
          <CourseResults courses={course.alsoOn} view="list" />
        </section>
      )}

      {course.similar.length > 0 && (
        <section className="mt-24">
          <h2 className="mb-5 text-[1.75rem] font-semibold tracking-[-0.035em]">
            {t.course.similar}
          </h2>
          <CourseResults courses={course.similar} view="list" />
        </section>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-14">
      <h2 className="mb-4 text-[1.375rem] font-semibold tracking-[-0.025em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A long description folds; the disclosure opens it without JavaScript. */
function Description({
  text,
  lang,
  t,
}: {
  text: string;
  lang?: string;
  t: Messages;
}) {
  if (text.length <= LONG_DESCRIPTION) {
    return (
      <p lang={lang} className="max-w-[68ch] text-[1.0625rem] leading-relaxed">
        {text}
      </p>
    );
  }
  return (
    <div className="max-w-[68ch] [&:has(details[open])_p]:line-clamp-none">
      <p lang={lang} className="line-clamp-6 text-[1.0625rem] leading-relaxed">
        {text}
      </p>
      <details className="group mt-2">
        <summary className="cursor-pointer list-none font-medium underline underline-offset-4 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">{t.course.readMore}</span>
          <span className="hidden group-open:inline">{t.course.collapse}</span>
        </summary>
      </details>
    </div>
  );
}

/**
 * The price history, honest about how much of it exists: a chart from two points,
 * one sentence for a price that has not moved, nothing for a course without a price.
 */
async function History({
  course,
  history,
  locale,
}: {
  course: CourseDetail;
  history: Promise<PricePoint[]>;
  locale: Locale;
}) {
  const t = messages[locale].course;
  const f = formatter(locale);
  const points = (await history).filter((p) => p.priceUah !== null);
  const [point] = points;
  if (!point) return null;
  return (
    <Section title={t.history}>
      {points.length === 1 ? (
        <p className="max-w-[68ch] rounded-xl border border-line bg-surface px-4 py-3.5 text-muted [&_b]:font-semibold [&_b]:text-foreground">
          {point.currency &&
          point.currency !== 'UAH' &&
          point.priceOriginal !== null ? (
            <>
              {t.holdsBefore(platformName(course.platform, locale))}
              <b>{f.money(point.priceOriginal, point.currency)}</b>
              {t.holdsAfter(f.date(point.capturedAt))}
            </>
          ) : (
            <>
              {t.unchangedBefore}
              <b>{f.uah(point.priceUah!)}</b>
              {t.unchangedAfter(f.date(point.capturedAt))}
            </>
          )}{' '}
          {!course.paused && t.nextPoint}
        </p>
      ) : (
        <>
          <p className="mb-4 text-muted">{t.historyLead}</p>
          <div className="rounded-2xl border border-line bg-surface p-5">
            <PriceChart points={points} until={course.lastSeenAt} />
          </div>
        </>
      )}
    </Section>
  );
}

function Sidebar({
  course,
  viewer,
  locale,
  t,
}: {
  course: CourseDetail;
  viewer: Awaited<ReturnType<typeof getViewer>>;
  locale: Locale;
  t: Messages;
}) {
  const f = formatter(locale);
  const saved = viewer.savedIds.has(course.id);
  const platform = platformName(course.platform, locale);
  // what the visitor should know before trusting the amount above
  const notes = [
    course.paused &&
      !course.stale &&
      t.course.paused(platform, f.date(course.lastSeenAt)),
    pricedForPoland(course) && t.course.pricedForPoland(platform),
  ].filter((note) => note !== false);
  const facts: Array<[string, string | false | null | undefined]> = [
    [t.course.facts.access, t.access[course.accessType]],
    [
      t.course.facts.certificate,
      course.hasCertificate ? t.course.yes : t.course.no,
    ],
    [t.course.facts.level, course.level && t.levels[course.level]],
    [
      t.course.facts.duration,
      course.durationHours !== null && `≈ ${f.hours(course.durationHours)}`,
    ],
    [t.course.facts.language, course.language && f.language(course.language)],
    [
      t.course.facts.format,
      course.nextStartDate
        ? t.course.start(f.date(course.nextStartDate))
        : course.selfPaced
          ? t.course.selfPaced
          : null,
    ],
  ];

  return (
    <div className="sticky top-[5.5rem] rounded-2xl border border-line-2 bg-surface p-2.5">
      <CourseCover
        src={course.imageUrl}
        platform={course.platform}
        locale={locale}
        sizes="(min-width: 1024px) 352px, 100vw"
        preload
      />
      <div className="px-3 pt-5 pb-3">
        <Price
          course={course}
          platform={course.platform}
          locale={locale}
          size="hero"
          align="start"
        />
        {/* where the amount came from and when the platform last showed it */}
        <p className="mt-3 border-t border-line pt-3 font-mono text-xs leading-relaxed text-dim">
          {course.priceOriginal !== null &&
            course.currency &&
            course.currency !== 'UAH' && (
              <>
                {t.course.atRate(
                  f.money(course.priceOriginal, course.currency),
                )}
                <br />
              </>
            )}
          {t.course.updated(f.shortDateTime(course.lastSeenAt))}
        </p>
        {/* a stale course says the same, and more, under its title */}
        {notes.map((note) => (
          <p key={note} className="mt-3 flex gap-2 text-sm">
            <AlertIcon size={18} className="mt-px shrink-0" />
            {note}
          </p>
        ))}
        <a
          href={course.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 flex h-12 items-center justify-center gap-2 rounded-xl bg-foreground px-4 font-medium text-background transition-[background-color,transform] hover:bg-primary-hover active:scale-[0.98]"
        >
          {t.course.goTo(platform)}
          <ExternalIcon size={18} />
          <span className="sr-only">{t.course.newTab}</span>
        </a>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <WishlistButton
            key={`${course.id}:${saved}`}
            courseId={course.id}
            saved={saved}
            loggedIn={viewer.user !== null}
            variant="full"
          />
          <CompareToggle courseId={course.id} variant="full" />
        </div>
        <p className="mt-2.5 text-[0.8125rem] text-dim">
          {course.paused ? t.course.pausedSaveHint : t.course.saveHint}
        </p>
        <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt className="text-dim">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
        </dl>
        {/* the admin's control example on live data */}
        {viewer.user?.role === 'admin' && (course.priceUah ?? 0) > 0 && (
          <SimulatePriceDrop courseId={course.id} />
        )}
      </div>
    </div>
  );
}
