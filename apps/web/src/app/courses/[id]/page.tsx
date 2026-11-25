import type { CourseDetail, PricePoint } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SimulatePriceDrop } from '@/components/admin/simulate-price-drop';
import { CompareToggle } from '@/components/compare';
import { CourseCover } from '@/components/course-cover';
import { CourseResults } from '@/components/course-card';
import { AlertIcon, ExternalIcon } from '@/components/icons';
import { PlatformBadge } from '@/components/platform-badge';
import { PriceChart } from '@/components/price-chart';
import { PriceDenomination } from '@/components/price-denomination';
import { Rating } from '@/components/rating';
import { WishlistButton } from '@/components/wishlist-button';
import { getCourse, getPriceHistory } from '@/lib/api';
import { courseJsonLd, jsonLdScript } from '@/lib/course-json-ld';
import {
  ACCESS_LABELS,
  formatDate,
  formatHours,
  formatMoney,
  formatUah,
  languageLabel,
  LEVEL_LABELS,
  platformInk,
} from '@/lib/format';
import { getViewer } from '@/lib/session';

/** Descriptions longer than this fold behind «Читати далі». */
const LONG_DESCRIPTION = 520;

async function loadCourse(params: Promise<{ id: string }>) {
  const { id } = await params;
  return /^\d+$/.test(id) ? getCourse(Number(id)) : null;
}

export async function generateMetadata({
  params,
}: PageProps<'/courses/[id]'>): Promise<Metadata> {
  const course = await loadCourse(params);
  return course
    ? {
        title: course.title,
        description: course.description ?? undefined,
        // link previews in messengers show the cover
        ...(course.imageUrl && { openGraph: { images: [course.imageUrl] } }),
      }
    : { title: 'Курс не знайдено' };
}

/** Rendered whole before the response starts, so the page works without JavaScript (see the catalog). */
export const instant = false;

export default function CoursePage({ params }: PageProps<'/courses/[id]'>) {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-4">
      <Course params={params} />
    </main>
  );
}

async function Course({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // requested together with the course instead of after it; a missing history is an empty chart
  const history = /^\d+$/.test(id)
    ? getPriceHistory(Number(id)).catch(() => [])
    : Promise.resolve([]);
  const course = await loadCourse(params);
  if (!course) notFound();
  const facts = [
    course.level && LEVEL_LABELS[course.level],
    course.durationHours !== null && formatHours(course.durationHours),
    course.language && languageLabel(course.language),
  ].filter(Boolean);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(courseJsonLd(course)) }}
      />
      <nav aria-label="Навігаційний ланцюжок" className="text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link
              href="/courses"
              className="hover:text-foreground hover:underline"
            >
              Каталог
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link
              href={`/courses?platform=${course.platform.code}`}
              className="hover:text-foreground hover:underline"
            >
              {course.platform.name}
            </Link>
          </li>
        </ol>
      </nav>

      {/* phones read top to bottom: the title, then the price and the way to the course,
          then the details; wide screens keep the price panel beside the text */}
      <div className="mt-5 grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_22rem] lg:grid-rows-[auto_1fr]">
        <header className="min-w-0 lg:col-start-1">
          <h1 className="text-[2rem] leading-tight font-bold tracking-tight sm:text-[2.5rem]">
            {course.title}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-lg">
            <PlatformBadge platform={course.platform} className="text-base" />
            {course.institution && (
              <Link
                href={`/courses?institution=${course.institution.slug}`}
                className="underline decoration-border-strong hover:decoration-foreground"
              >
                {course.institution.name}
              </Link>
            )}
          </p>
          <p className="mt-3 text-muted">
            <Rating rating={course.rating} count={course.ratingsCount} />
            {facts.length > 0 && ` · ${facts.join(' · ')}`}
          </p>
          {course.stale && (
            <p className="mt-5 flex gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3">
              <AlertIcon size={20} className="mt-0.5 shrink-0 text-warning" />
              <span>
                Курс давно не трапляється в синхронізаціях{' '}
                {course.platform.name} (востаннє {formatDate(course.lastSeenAt)}
                ), тому його немає в каталозі. Ціна й опис можуть бути
                неактуальними: перевірте їх на сайті платформи.
              </span>
            </p>
          )}
        </header>

        <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Sidebar course={course} viewer={await getViewer()} />
        </aside>

        <article className="min-w-0 lg:col-start-1 [&>section:first-child]:mt-0">
          {course.description && (
            <Section title="Про курс">
              {course.descriptionTranslation ? (
                <>
                  <Description
                    text={course.descriptionTranslation.text}
                    lang={course.descriptionTranslation.lang}
                  />
                  <details className="mt-3 max-w-[70ch] text-sm">
                    <summary className="cursor-pointer text-muted underline underline-offset-4 hover:text-foreground">
                      Машинний переклад: Google. Показати оригінал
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
                <Description text={course.description} />
              )}
            </Section>
          )}

          <History course={course} history={history} />

          {course.syllabus.length > 0 && (
            <Section title="Програма курсу">
              <ol className="divide-y divide-border border-y border-border">
                {course.syllabus.map((module, i) => (
                  <li key={module} className="flex gap-4 py-3">
                    <span
                      className="w-6 shrink-0 text-right font-bold tabular-nums"
                      style={{ color: platformInk(course.platform.code) }}
                    >
                      {i + 1}
                    </span>
                    {module}
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {course.instructors.length > 0 && (
            <Section title="Викладачі">
              <p>{course.instructors.join(', ')}</p>
            </Section>
          )}

          {course.categories.length > 0 && (
            <Section title="Теми">
              <ul className="flex flex-wrap gap-2">
                {course.categories.map((category) => (
                  <li key={category.slug}>
                    <Link
                      href={`/courses?category=${category.slug}`}
                      className="flex h-9 items-center rounded-lg border border-border-strong bg-card px-3 text-sm transition-colors hover:border-foreground"
                    >
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
              {course.sourceCategories.length > 0 && (
                <p className="mt-2 text-sm text-muted">
                  На {course.platform.name}:{' '}
                  {course.sourceCategories.join(', ')}
                </p>
              )}
            </Section>
          )}
        </article>
      </div>

      {course.alsoOn.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-bold tracking-tight">
            Цей курс є й на інших платформах
          </h2>
          <p className="mt-1 mb-4 text-muted">
            Та сама назва й викладачі: порівняйте умови та ціну.
          </p>
          <CourseResults courses={course.alsoOn} view="list" />
        </section>
      )}

      {course.similar.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-4 text-2xl font-bold tracking-tight">
            Схожі курси
          </h2>
          <CourseResults courses={course.similar} view="list" />
        </section>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** A long description folds; the disclosure opens it without JavaScript. */
function Description({ text, lang }: { text: string; lang?: string }) {
  if (text.length <= LONG_DESCRIPTION) {
    return (
      <p lang={lang} className="max-w-[70ch] text-[1.0625rem] leading-relaxed">
        {text}
      </p>
    );
  }
  return (
    <div className="max-w-[70ch] [&:has(details[open])_p]:line-clamp-none">
      <p lang={lang} className="line-clamp-6 text-[1.0625rem] leading-relaxed">
        {text}
      </p>
      <details className="group mt-2">
        <summary className="cursor-pointer list-none font-bold text-accent underline underline-offset-4 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Читати далі</span>
          <span className="hidden group-open:inline">Згорнути</span>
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
}: {
  course: CourseDetail;
  history: Promise<PricePoint[]>;
}) {
  const points = (await history).filter((p) => p.priceUah !== null);
  if (points.length === 0) return null;
  return (
    <Section title="Історія ціни">
      {points.length === 1 ? (
        <p className="max-w-[70ch] rounded-lg border border-border bg-card px-4 py-3">
          {points[0].currency &&
          points[0].currency !== 'UAH' &&
          points[0].priceOriginal !== null ? (
            <>
              {course.platform.name} тримає ціну{' '}
              <b>{formatMoney(points[0].priceOriginal, points[0].currency)}</b>{' '}
              з {formatDate(points[0].capturedAt)}; у гривнях вона змінюється
              лише разом із курсом НБУ.
            </>
          ) : (
            <>
              Ціна <b>{formatUah(points[0].priceUah!)}</b> не змінювалась з{' '}
              {formatDate(points[0].capturedAt)}.
            </>
          )}{' '}
          Нова точка зʼявиться, коли платформа змінить ціну.
        </p>
      ) : (
        <>
          <p className="mb-3 text-muted">
            Ціна в гривнях за курсом НБУ на день зміни; нова точка зʼявляється,
            коли платформа змінює ціну.
          </p>
          <div className="note-frame bg-card p-4">
            <PriceChart
              points={points}
              until={course.lastSeenAt}
              ink={platformInk(course.platform.code)}
            />
          </div>
        </>
      )}
    </Section>
  );
}

function Sidebar({
  course,
  viewer,
}: {
  course: CourseDetail;
  viewer: Awaited<ReturnType<typeof getViewer>>;
}) {
  const saved = viewer.savedIds.has(course.id);
  const facts: Array<[string, ReactNode]> = [
    ['Доступ', ACCESS_LABELS[course.accessType]],
    ['Сертифікат', course.hasCertificate ? 'Так' : 'Ні'],
    ['Рівень', course.level && LEVEL_LABELS[course.level]],
    [
      'Тривалість',
      course.durationHours !== null && `≈ ${formatHours(course.durationHours)}`,
    ],
    ['Мова', course.language && languageLabel(course.language)],
    [
      'Формат',
      course.nextStartDate
        ? `Старт ${formatDate(course.nextStartDate)}`
        : course.selfPaced
          ? 'У власному темпі'
          : null,
    ],
  ];

  return (
    <div className="note-frame sticky top-6 overflow-hidden bg-card">
      <CourseCover
        src={course.imageUrl}
        platform={course.platform}
        sizes="(min-width: 1024px) 352px, 100vw"
        preload
      />
      <div className="p-5">
        <PriceDenomination
          course={course}
          platform={course.platform}
          size="hero"
        />
        {course.priceOriginal !== null &&
          course.currency &&
          course.currency !== 'UAH' && (
            <p className="mt-2 text-sm text-muted">
              {formatMoney(course.priceOriginal, course.currency)} за курсом НБУ
            </p>
          )}
        <a
          href={course.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 flex h-12 items-center justify-center gap-2 rounded-lg bg-accent px-4 font-bold text-accent-foreground transition-opacity hover:opacity-90"
        >
          Перейти до курсу на {course.platform.name}
          <ExternalIcon size={18} />
          <span className="sr-only">(відкриється в новій вкладці)</span>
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
        <p className="mt-2 text-sm text-muted">
          Збережіть курс, і ми напишемо, коли він подешевшає.
        </p>
        <dl className="mt-5 divide-y divide-border border-t border-border">
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-bold">{value}</dd>
              </div>
            ))}
        </dl>
        <p className="mt-3 text-sm text-muted">
          Дані оновлено {formatDate(course.lastSeenAt)}
        </p>
        {viewer.user?.role === 'admin' && (course.priceUah ?? 0) > 0 && (
          <SimulatePriceDrop courseId={course.id} />
        )}
      </div>
    </div>
  );
}
