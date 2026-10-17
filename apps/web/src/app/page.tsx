import Link from 'next/link';
import { Suspense } from 'react';
import { CourseGrid, CourseGridSkeleton } from '@/components/course-card';
import { SearchBox } from '@/components/search-box';
import { getCategories, getCourses, getFilters } from '@/lib/api';
import { coursesCount, PLATFORM_COLORS } from '@/lib/format';

const COLLECTIONS = [
  {
    title: 'Безкоштовні з сертифікатом',
    query: 'free=true&certificate=true&sort=rating',
  },
  { title: 'Українською мовою', query: 'language=uk&sort=rating' },
  { title: 'Популярні курси', query: 'sort=popular' },
];

export default function Home() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-10">
      <section className="mx-auto max-w-3xl py-8 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Усі онлайн-курси в одному місці
        </h1>
        <p className="mt-4 text-lg text-muted">
          Шукайте серед курсів Coursera, Udemy, edX, Prometheus та EdEra,
          порівнюйте ціни в гривнях і переходьте на платформу.
        </p>
        <div className="mx-auto mt-8 max-w-xl">
          <SearchBox size="lg" />
        </div>
      </section>

      <Suspense fallback={<div className="h-24" />}>
        <Platforms />
      </Suspense>

      <Suspense fallback={<div className="mt-12 h-32" />}>
        <Topics />
      </Suspense>

      {COLLECTIONS.map((collection) => (
        <section key={collection.title} className="mt-12">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-xl font-semibold">{collection.title}</h2>
            <Link
              href={`/courses?${collection.query}`}
              className="text-sm text-accent hover:underline"
            >
              Усі →
            </Link>
          </div>
          <Suspense fallback={<CourseGridSkeleton count={3} />}>
            <Collection query={collection.query} />
          </Suspense>
        </section>
      ))}
    </main>
  );
}

async function Platforms() {
  const { platforms } = await getFilters();
  const total = platforms.reduce((sum, p) => sum + p.count, 0);
  return (
    <section className="mt-4">
      <p className="mb-4 text-center text-sm text-muted">
        {coursesCount(total)} з {platforms.length} платформ
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {platforms.map((p) => (
          <Link
            key={p.code}
            href={`/courses?platform=${p.code}`}
            className="rounded-xl border border-border bg-card p-4 transition hover:border-accent/60"
          >
            <div className="flex items-center gap-2 font-semibold">
              <span
                aria-hidden
                className="size-2.5 rounded-full"
                style={{ background: PLATFORM_COLORS[p.code] }}
              />
              {p.name}
            </div>
            <div className="mt-1 text-sm text-muted">
              {coursesCount(p.count)}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

async function Topics() {
  const topics = (await getCategories())
    .filter((c) => c.slug !== 'other' && c.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-xl font-semibold">Популярні теми</h2>
        <Link
          href="/categories"
          className="text-sm text-accent hover:underline"
        >
          Усі теми →
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        {topics.map((topic) => (
          <Link
            key={topic.slug}
            href={`/courses?category=${topic.slug}`}
            className="rounded-full border border-border bg-card px-4 py-2 text-sm hover:border-accent/60"
          >
            {topic.name} <span className="text-muted">{topic.count}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

async function Collection({ query }: { query: string }) {
  const { items } = await getCourses(
    new URLSearchParams(`${query}&pageSize=3`),
  );
  return <CourseGrid courses={items} />;
}
