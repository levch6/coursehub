import type { CourseCard as Course } from '@coursehub/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { courseTitle, localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { formatter } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { CompareToggle } from './compare';
import { CourseCover } from './course-cover';
import { PlatformBadge } from './platform-badge';
import { Price } from './price';
import { Rating } from './rating';
import { WishlistButton } from './wishlist-button';

export type ResultsView = 'list' | 'grid';

interface ItemProps {
  course: Course;
  saved: boolean;
  loggedIn: boolean;
  locale: Locale;
  /** A line about this course in this list (e.g. when its price dropped). */
  note?: ReactNode;
}

const facts = (course: Course, locale: Locale): string[] => {
  const f = formatter(locale);
  return [
    course.level && messages[locale].levels[course.level],
    course.durationHours !== null && f.hours(course.durationHours),
    course.language && f.language(course.language),
  ].filter((fact): fact is string => typeof fact === 'string' && fact !== '');
};

/** The title link stretches over the whole item; the buttons sit above it. */
function TitleLink({
  course,
  locale,
  className,
}: {
  course: Course;
  locale: Locale;
  className: string;
}) {
  return (
    <Link
      href={localePath(locale, `/courses/${course.id}`)}
      className={`after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-foreground ${className}`}
    >
      {courseTitle(course, locale)}
    </Link>
  );
}

function Actions({ course, saved, loggedIn }: Omit<ItemProps, 'locale'>) {
  return (
    <>
      <WishlistButton
        // remounts when the session changes (after logout the heart empties)
        key={`${course.id}:${saved}`}
        courseId={course.id}
        saved={saved}
        loggedIn={loggedIn}
      />
      <CompareToggle courseId={course.id} />
    </>
  );
}

/** A catalog row: the cover, the title with its facts, the price, the two actions. */
export function CourseRow({
  course,
  saved,
  loggedIn,
  locale,
  note,
}: ItemProps) {
  const details = facts(course, locale);
  return (
    <article className="relative grid grid-cols-[88px_1fr] gap-x-4 gap-y-3 px-3 py-4 transition-colors hover:bg-surface sm:grid-cols-[128px_1fr_auto_auto] sm:items-center sm:gap-x-5">
      <CourseCover
        src={course.imageUrl}
        platform={course.platform}
        sizes="128px"
        className="row-span-3 self-start sm:row-span-1 sm:self-center"
      />
      <div className="min-w-0">
        <h3 className="line-clamp-2 leading-snug font-medium" data-decode>
          <TitleLink course={course} locale={locale} className="" />
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.8125rem] text-dim">
          <PlatformBadge platform={course.platform} />
          {course.institution && (
            <span className="min-w-0 truncate">{course.institution.name}</span>
          )}
          {details.map((d) => (
            <span key={d}>{d}</span>
          ))}
          <Rating
            rating={course.rating}
            count={course.ratingsCount}
            locale={locale}
          />
        </p>
        {note && <p className="mt-1.5 text-sm font-medium">{note}</p>}
      </div>
      <Price
        course={course}
        platform={course.platform}
        locale={locale}
        align="start"
        className="col-start-2 sm:col-start-3 sm:min-w-32 sm:items-end sm:text-right"
      />
      <div className="col-start-2 flex gap-1.5 sm:col-start-4">
        <Actions course={course} saved={saved} loggedIn={loggedIn} />
      </div>
    </article>
  );
}

/** The grid alternative: a larger cover, the same facts and price. */
export function CourseCard({ course, saved, loggedIn, locale }: ItemProps) {
  return (
    <article className="relative flex w-full flex-col gap-3 rounded-2xl border border-line bg-surface p-2.5 pb-3.5 transition-[border-color,translate] duration-300 hover:-translate-y-0.5 hover:border-line-3">
      <CourseCover
        src={course.imageUrl}
        platform={course.platform}
        // three columns from xl (about 300 px), two from sm, one below
        sizes="(min-width: 1280px) 320px, (min-width: 640px) 50vw, 100vw"
      />
      <div className="flex flex-1 flex-col gap-1 px-1.5">
        <h3 className="line-clamp-3 leading-snug font-medium" data-decode>
          <TitleLink course={course} locale={locale} className="" />
        </h3>
        <p className="flex min-w-0 flex-wrap items-center gap-x-2.5 text-[0.8125rem] text-dim">
          <PlatformBadge platform={course.platform} className="shrink-0" />
          {course.durationHours !== null && (
            <span>{formatter(locale).hours(course.durationHours)}</span>
          )}
          <Rating
            rating={course.rating}
            count={course.ratingsCount}
            locale={locale}
          />
        </p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          <Price
            course={course}
            platform={course.platform}
            locale={locale}
            size="card"
            align="start"
          />
          <div className="relative flex shrink-0 gap-1.5">
            <Actions course={course} saved={saved} loggedIn={loggedIn} />
          </div>
        </div>
      </div>
    </article>
  );
}

/** Knows the visitor (once per request) to mark saved courses. */
export async function CourseResults({
  courses,
  view = 'grid',
  notes,
}: {
  courses: Course[];
  view?: ResultsView;
  /** Per course id: a line shown in its row. */
  notes?: Map<number, ReactNode>;
}) {
  const { user, savedIds } = await getViewer();
  const loggedIn = user !== null;
  const locale = await getLocale();
  if (view === 'list') {
    return (
      <ul className="divide-y divide-line border-y border-line">
        {courses.map((course) => (
          <li key={course.id}>
            <CourseRow
              course={course}
              saved={savedIds.has(course.id)}
              loggedIn={loggedIn}
              locale={locale}
              note={notes?.get(course.id)}
            />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course) => (
        <li key={course.id} className="flex">
          <CourseCard
            course={course}
            saved={savedIds.has(course.id)}
            loggedIn={loggedIn}
            locale={locale}
          />
        </li>
      ))}
    </ul>
  );
}

export function CourseResultsSkeleton({
  count = 6,
  view = 'grid',
}: {
  count?: number;
  view?: ResultsView;
}) {
  if (view === 'list') {
    return (
      <div className="divide-y divide-line border-y border-line">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex animate-pulse gap-5 px-3 py-4">
            <div className="h-[72px] w-[128px] rounded-lg bg-surface-2" />
            <div className="flex-1 space-y-2 pt-1">
              <div className="h-4 w-2/3 rounded bg-surface-2" />
              <div className="h-3 w-1/3 rounded bg-surface-2" />
            </div>
            <div className="h-10 w-28 rounded bg-surface-2" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="animate-pulse overflow-hidden rounded-2xl border border-line bg-surface p-2.5"
        >
          <div className="aspect-video rounded-lg bg-surface-2" />
          <div className="h-44" />
        </div>
      ))}
    </div>
  );
}
