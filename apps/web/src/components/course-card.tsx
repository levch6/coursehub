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
import { PriceDenomination } from './price-denomination';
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

const facts = (course: Course, locale: Locale) => {
  const f = formatter(locale);
  return [
    course.level && messages[locale].levels[course.level],
    course.durationHours !== null && f.hours(course.durationHours),
    course.language && f.language(course.language),
  ].filter(Boolean);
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
      className={`after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent ${className}`}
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

/** A catalog row: a stamp-size cover, the facts, and the price as a denomination. */
export function CourseRow({
  course,
  saved,
  loggedIn,
  locale,
  note,
}: ItemProps) {
  const details = facts(course, locale);
  return (
    <article className="relative grid grid-cols-[88px_1fr_auto] gap-x-4 gap-y-3 rounded-[inherit] px-4 py-4 transition-colors hover:bg-accent-soft/50 sm:grid-cols-[120px_1fr_12.5rem_auto] sm:items-center sm:gap-x-5 sm:px-5">
      <CourseCover
        src={course.imageUrl}
        platform={course.platform}
        sizes="120px"
        className="row-span-2 self-start rounded-md sm:row-span-1 sm:self-center"
      />
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-[1.0625rem] leading-snug font-bold">
          <TitleLink
            course={course}
            locale={locale}
            className="hover:underline"
          />
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <PlatformBadge platform={course.platform} />
          {course.institution && (
            <span className="min-w-0 truncate">{course.institution.name}</span>
          )}
        </p>
        <p className="mt-1.5 text-sm text-muted">
          <Rating
            rating={course.rating}
            count={course.ratingsCount}
            locale={locale}
          />
          {details.length > 0 && ` · ${details.join(' · ')}`}
        </p>
        {note && <p className="mt-1.5 text-sm font-bold text-serial">{note}</p>}
      </div>
      <PriceDenomination
        course={course}
        platform={course.platform}
        locale={locale}
        size="row"
        align="adaptive"
        className="col-start-2 sm:col-start-3"
      />
      <div className="col-start-3 row-span-2 row-start-1 flex flex-col gap-2 sm:col-start-4 sm:row-span-1 sm:flex-row">
        <Actions course={course} saved={saved} loggedIn={loggedIn} />
      </div>
    </article>
  );
}

/** The grid alternative: a smaller cover, the same facts and price. */
export function CourseCard({ course, saved, loggedIn, locale }: ItemProps) {
  return (
    <article className="relative flex w-full flex-col overflow-hidden rounded-[4px] border border-border-strong bg-card transition-[border-color,box-shadow] hover:border-foreground hover:shadow-[0_6px_18px_-10px_rgb(0_0_0/0.35)]">
      <CourseCover
        src={course.imageUrl}
        platform={course.platform}
        // three columns from xl (about 300 px), two from sm, one below
        sizes="(min-width: 1280px) 320px, (min-width: 640px) 50vw, 100vw"
      />
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-3 leading-snug font-bold">
          <TitleLink
            course={course}
            locale={locale}
            className="hover:underline"
          />
        </h3>
        <p className="mt-1 flex min-w-0 items-center gap-x-2 text-sm text-muted">
          <PlatformBadge platform={course.platform} className="shrink-0" />
          {course.institution && (
            <span className="truncate">{course.institution.name}</span>
          )}
        </p>
        <p className="mt-2 text-sm text-muted">
          <Rating
            rating={course.rating}
            count={course.ratingsCount}
            locale={locale}
          />
          {course.durationHours !== null &&
            ` · ${formatter(locale).hours(course.durationHours)}`}
        </p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <PriceDenomination
            course={course}
            platform={course.platform}
            locale={locale}
            size="card"
          />
          <div className="flex shrink-0 gap-2">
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
      <ul className="note-frame divide-y divide-border bg-card">
        {courses.map((course) => (
          <li
            key={course.id}
            className="first:rounded-t-[3px] last:rounded-b-[3px]"
          >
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
      <div className="note-frame divide-y divide-border bg-card">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex animate-pulse gap-5 p-5">
            <div className="h-[68px] w-[120px] rounded-md bg-border/50" />
            <div className="flex-1 space-y-2 pt-1">
              <div className="h-4 w-2/3 rounded bg-border/50" />
              <div className="h-3 w-1/3 rounded bg-border/40" />
            </div>
            <div className="h-10 w-28 rounded bg-border/40" />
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
          className="animate-pulse overflow-hidden rounded-[4px] border border-border bg-card"
        >
          <div className="aspect-video bg-border/40" />
          <div className="h-44" />
        </div>
      ))}
    </div>
  );
}
