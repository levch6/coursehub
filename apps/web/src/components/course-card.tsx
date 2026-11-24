import type { CourseCard as Course } from '@coursehub/contracts';
import Link from 'next/link';
import { formatHours, languageLabel, LEVEL_LABELS } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { CompareToggle } from './compare';
import { CourseCover } from './course-cover';
import { CoursePrice } from './course-price';
import { PlatformBadge } from './platform-badge';
import { Rating } from './rating';
import { WishlistButton } from './wishlist-button';

export function CourseCard({
  course,
  saved,
  loggedIn,
}: {
  course: Course;
  saved: boolean;
  loggedIn: boolean;
}) {
  const facts = [
    course.level && LEVEL_LABELS[course.level],
    course.durationHours !== null && formatHours(course.durationHours),
    course.language && languageLabel(course.language),
  ].filter(Boolean);

  return (
    <article className="relative flex flex-col rounded-xl border border-border bg-card p-4 transition hover:border-accent/60 hover:shadow-sm">
      <CourseCover
        src={course.imageUrl}
        platform={course.platform}
        // the grid: one column on phones, two from sm, three (about 300–420 px) from xl
        sizes="(min-width: 1280px) 384px, (min-width: 640px) 50vw, 100vw"
        // flush with the card's border; 11px = the card's 12px radius minus the border
        className="-mx-4 -mt-4 mb-3 rounded-t-[11px]"
      />
      <div className="flex items-center justify-between gap-2">
        <PlatformBadge platform={course.platform} />
        {course.hasCertificate && (
          <span className="text-xs text-muted">Сертифікат</span>
        )}
      </div>
      <h3 className="mt-3 leading-snug font-semibold">
        <Link
          href={`/courses/${course.id}`}
          // the outline moves to the overlay that covers the whole card
          className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-background"
        >
          {course.title}
        </Link>
      </h3>
      {course.institution && (
        <p className="mt-1 text-sm text-muted">{course.institution.name}</p>
      )}
      <div className="mt-2">
        <Rating rating={course.rating} count={course.ratingsCount} />
      </div>
      {facts.length > 0 && (
        <p className="mt-2 text-xs text-muted">{facts.join(' · ')}</p>
      )}
      <div className="mt-auto flex items-end justify-between gap-2 pt-4">
        <CoursePrice course={course} />
        <div className="flex shrink-0 gap-1.5">
          <CompareToggle courseId={course.id} />
          <WishlistButton
            // remounts when the session changes (after logout the heart empties)
            key={`${course.id}:${saved}`}
            courseId={course.id}
            saved={saved}
            loggedIn={loggedIn}
          />
        </div>
      </div>
    </article>
  );
}

/** Knows the visitor (once per request) to mark saved courses. */
export async function CourseGrid({ courses }: { courses: Course[] }) {
  const { user, savedIds } = await getViewer();
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course) => (
        <CourseCard
          key={course.id}
          course={course}
          saved={savedIds.has(course.id)}
          loggedIn={user !== null}
        />
      ))}
    </div>
  );
}

export function CourseGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="animate-pulse rounded-xl border border-border bg-card"
        >
          <div className="aspect-video rounded-t-[11px] bg-border/40" />
          <div className="h-48" />
        </div>
      ))}
    </div>
  );
}
