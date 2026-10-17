import type { CourseCard as Course } from '@coursehub/contracts';
import Link from 'next/link';
import { formatHours, languageLabel, LEVEL_LABELS } from '@/lib/format';
import { CoursePrice } from './course-price';
import { PlatformBadge } from './platform-badge';
import { Rating } from './rating';

export function CourseCard({ course }: { course: Course }) {
  const facts = [
    course.level && LEVEL_LABELS[course.level],
    course.durationHours !== null && formatHours(course.durationHours),
    course.language && languageLabel(course.language),
  ].filter(Boolean);

  return (
    <article className="relative flex flex-col rounded-xl border border-border bg-card p-4 transition hover:border-accent/60 hover:shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <PlatformBadge platform={course.platform} />
        {course.hasCertificate && (
          <span className="text-xs text-muted">Сертифікат</span>
        )}
      </div>
      <h3 className="mt-3 leading-snug font-semibold">
        <Link
          href={`/courses/${course.id}`}
          className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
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
      <div className="mt-auto pt-4">
        <CoursePrice course={course} />
      </div>
    </article>
  );
}

export function CourseGrid({ courses }: { courses: Course[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course) => (
        <CourseCard key={course.id} course={course} />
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
          className="h-52 animate-pulse rounded-xl border border-border bg-card"
        />
      ))}
    </div>
  );
}
