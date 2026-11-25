import type { CourseDetail } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { CourseResults } from '@/components/course-card';
import { CompareToggle } from '@/components/compare';
import { CourseCover } from '@/components/course-cover';
import { CoursePrice } from '@/components/course-price';
import { PriceChart } from '@/components/price-chart';
import { PlatformBadge } from '@/components/platform-badge';
import { Rating } from '@/components/rating';
import { WishlistButton } from '@/components/wishlist-button';
import { getCourse, getPriceHistory } from '@/lib/api';
import { courseJsonLd, jsonLdScript } from '@/lib/course-json-ld';
import { getViewer } from '@/lib/session';
import {
  ACCESS_LABELS,
  formatDate,
  formatHours,
  languageLabel,
  LEVEL_LABELS,
} from '@/lib/format';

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

export default function CoursePage({ params }: PageProps<'/courses/[id]'>) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-card" />}
      >
        <Course params={params} />
      </Suspense>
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

  return (
    <>
      <nav className="text-sm text-muted">
        <Link href="/courses" className="hover:text-foreground">
          Каталог
        </Link>
        {' / '}
        <Link
          href={`/courses?platform=${course.platform.code}`}
          className="hover:text-foreground"
        >
          {course.platform.name}
        </Link>
      </nav>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(courseJsonLd(course)) }}
      />
      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_340px]">
        <article>
          <PlatformBadge platform={course.platform} />
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            {course.title}
          </h1>
          {course.institution && (
            <p className="mt-2 text-muted">{course.institution.name}</p>
          )}
          <div className="mt-3">
            <Rating rating={course.rating} count={course.ratingsCount} />
          </div>
          {course.stale && (
            <p className="mt-4 rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning">
              Курс давно не трапляється в синхронізаціях {course.platform.name}{' '}
              (востаннє {formatDate(course.lastSeenAt)}), тому його немає в
              каталозі. Ціна й опис можуть бути неактуальними: перевірте їх на
              сайті платформи.
            </p>
          )}

          {course.description && (
            <section className="mt-8">
              <h2 className="text-lg font-semibold">Про курс</h2>
              <p className="mt-2 leading-relaxed">{course.description}</p>
            </section>
          )}

          <section className="mt-8">
            <h2 className="text-lg font-semibold">Історія ціни</h2>
            <p className="mt-1 mb-3 text-sm text-muted">
              Ціна в гривнях за курсом НБУ на день зміни; нова точка
              зʼявляється, коли платформа змінює ціну.
            </p>
            <PriceChart points={await history} until={course.lastSeenAt} />
          </section>

          {course.syllabus.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg font-semibold">Програма курсу</h2>
              <ol className="mt-3 space-y-2">
                {course.syllabus.map((module, i) => (
                  <li
                    key={module}
                    className="flex gap-3 rounded-lg border border-border bg-card px-4 py-3"
                  >
                    <span className="text-muted">{i + 1}.</span>
                    {module}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {course.instructors.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg font-semibold">Викладачі</h2>
              <p className="mt-2">{course.instructors.join(', ')}</p>
            </section>
          )}

          {course.categories.length > 0 && (
            <div className="mt-8 flex flex-wrap gap-2">
              {course.categories.map((category) => (
                <Link
                  key={category.slug}
                  href={`/courses?category=${category.slug}`}
                  className="rounded-full bg-accent-soft px-3 py-1 text-xs hover:underline"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          )}
          {course.sourceCategories.length > 0 && (
            <p className="mt-2 text-xs text-muted">
              На {course.platform.name}: {course.sourceCategories.join(', ')}
            </p>
          )}
        </article>

        <aside>
          <CourseCover
            src={course.imageUrl}
            platform={course.platform}
            sizes="(min-width: 1024px) 340px, 100vw"
            preload
            className="mb-4 rounded-xl border border-border"
          />
          <Sidebar course={course} viewer={await getViewer()} />
        </aside>
      </div>

      {course.alsoOn.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-semibold">
            Цей курс є й на інших платформах
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted">
            Та сама назва й викладачі: порівняйте умови та ціну.
          </p>
          <CourseResults courses={course.alsoOn} />
        </section>
      )}

      {course.similar.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-semibold">Схожі курси</h2>
          <CourseResults courses={course.similar} />
        </section>
      )}
    </>
  );
}

function Sidebar({
  course,
  viewer,
}: {
  course: CourseDetail;
  viewer: Awaited<ReturnType<typeof getViewer>>;
}) {
  const facts: Array<[string, ReactNode]> = [
    ['Платформа', course.platform.name],
    [
      'Заклад',
      course.institution && (
        <Link
          href={`/courses?institution=${course.institution.slug}`}
          className="text-accent hover:underline"
        >
          {course.institution.name}
        </Link>
      ),
    ],
    ['Рівень', course.level && LEVEL_LABELS[course.level]],
    [
      'Тривалість',
      (course.durationHours !== null || course.durationText) && (
        <>
          {course.durationHours !== null &&
            `≈ ${formatHours(course.durationHours)}`}
          {course.durationText && (
            <span className="block text-xs text-muted">
              {course.durationText}
            </span>
          )}
        </>
      ),
    ],
    ['Мова', course.language && languageLabel(course.language)],
    ['Сертифікат', course.hasCertificate ? 'Так' : 'Ні'],
    [
      'Формат',
      course.nextStartDate
        ? `Старт ${formatDate(course.nextStartDate)}`
        : course.selfPaced
          ? 'У власному темпі'
          : null,
    ],
    ['Доступ', ACCESS_LABELS[course.accessType]],
  ];

  return (
    <div className="sticky top-6 rounded-xl border border-border bg-card p-5">
      <CoursePrice course={course} size="lg" />
      {course.priceOriginal !== null &&
        course.currency &&
        course.currency !== 'UAH' && (
          <p className="mt-1 text-xs text-muted">
            {course.priceOriginal} {course.currency} за курсом НБУ
          </p>
        )}
      <a
        href={course.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 flex h-11 items-center justify-center rounded-lg bg-accent font-medium text-accent-foreground hover:opacity-90"
      >
        Перейти до курсу на {course.platform.name} ↗
      </a>
      <div className="mt-2 grid gap-2">
        <WishlistButton
          key={`${course.id}:${viewer.savedIds.has(course.id)}`}
          courseId={course.id}
          saved={viewer.savedIds.has(course.id)}
          loggedIn={viewer.user !== null}
          variant="full"
        />
        <CompareToggle courseId={course.id} variant="full" />
      </div>
      <dl className="mt-5 space-y-2.5 text-sm">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
      </dl>
      <p className="mt-5 text-xs text-muted">
        Дані оновлено {formatDate(course.lastSeenAt)}
      </p>
    </div>
  );
}
