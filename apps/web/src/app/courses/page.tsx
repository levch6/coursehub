import type { CourseSort, SearchFacets } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment, Suspense } from 'react';
import { SortSelect } from '@/components/auto-submit';
import { CourseGrid, CourseGridSkeleton } from '@/components/course-card';
import { FILTERS_FORM_ID, FiltersPanel } from '@/components/filters-panel';
import { FiltersToggle } from '@/components/filters-toggle';
import { Pagination } from '@/components/pagination';
import { SearchBox } from '@/components/search-box';
import { searchCourses } from '@/lib/api';
import { coursesCount } from '@/lib/format';
import {
  catalogQuery,
  first,
  type SearchParams,
  values,
} from '@/lib/search-params';

export const metadata: Metadata = { title: 'Каталог курсів' };

export default function CoursesPage({ searchParams }: PageProps<'/courses'>) {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Suspense fallback={<CatalogSkeleton />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Catalog({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const result = await searchCourses(catalogQuery(params).toString());
  const q = first(params, 'q');
  const sortParam = first(params, 'sort') as CourseSort | undefined;
  // the same default as the API: relevance for a text query, popularity otherwise
  const sort: CourseSort =
    sortParam && (sortParam !== 'relevance' || q)
      ? sortParam
      : q
        ? 'relevance'
        : 'popular';
  // remount the uncontrolled inputs when the URL changes (e.g. "Скинути")
  const formKey = catalogQuery(params).toString();
  const activeFilters = (
    [
      'platform',
      'language',
      'level',
      'category',
      'institution',
      'priceMin',
      'priceMax',
      'ratingMin',
      'free',
      'certificate',
    ] as const
  ).reduce((count, key) => count + values(params, key).length, 0);

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">
        {catalogTitle(params, result.facets)}
      </h1>
      <div className="mt-6 grid gap-4 lg:grid-cols-[260px_1fr] lg:gap-8">
        <aside className="min-w-0">
          <FiltersToggle activeCount={activeFilters}>
            <Fragment key={formKey}>
              <FiltersPanel
                facets={result.facets}
                params={params}
                showCounts={!result.degraded}
              />
            </Fragment>
          </FiltersToggle>
        </aside>
        <section className="min-w-0">
          <SearchBox key={formKey} defaultValue={first(params, 'q')} />
          <div className="mt-4 mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              Знайдено {coursesCount(result.total)}
            </p>
            <SortSelect
              key={formKey}
              form={FILTERS_FORM_ID}
              value={sort}
              withRelevance={Boolean(q)}
            />
          </div>
          {result.degraded && (
            <p className="mb-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-2 text-sm">
              Розумний пошук тимчасово недоступний: показуємо прості результати
              без виправлення помилок у запиті.
            </p>
          )}
          {result.items.length > 0 ? (
            <>
              <CourseGrid courses={result.items} />
              <Pagination
                page={result.page}
                total={result.total}
                pageSize={result.pageSize}
                params={params}
              />
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-10 text-center">
              <p className="font-medium">Нічого не знайдено</p>
              <p className="mt-1 text-sm text-muted">
                Спробуйте змінити запит або{' '}
                <Link href="/courses" className="text-accent hover:underline">
                  скинути фільтри
                </Link>
                .
              </p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

/** A topic, platform or institution page is the catalog with one filter set. */
function catalogTitle(params: SearchParams, facets: SearchFacets): string {
  const only = (key: 'category' | 'platform' | 'institution') => {
    let selected = values(params, key);
    if (key === 'category') {
      // a section with one of its subsections selected is the subsection (as in the API)
      const parents = new Set(
        facets.categories
          .filter((c) => c.parentSlug && selected.includes(c.slug))
          .map((c) => c.parentSlug),
      );
      selected = selected.filter((slug) => !parents.has(slug));
    }
    return selected.length === 1 ? selected[0] : undefined;
  };
  const category = only('category');
  const platform = only('platform');
  const institution = only('institution');
  if (category) {
    const found = facets.categories.find((c) => c.slug === category);
    if (found) return `Курси: ${found.name}`;
  }
  if (platform) {
    const found = facets.platforms.find((p) => p.code === platform);
    if (found) return `Курси на ${found.name}`;
  }
  if (institution) {
    const found = facets.institutions.find((i) => i.slug === institution);
    if (found) return `Курси від ${found.name}`;
  }
  return 'Каталог курсів';
}

function CatalogSkeleton() {
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Каталог курсів</h1>
      <div className="mt-6 grid gap-4 lg:grid-cols-[260px_1fr] lg:gap-8">
        <div className="h-96 animate-pulse rounded-xl bg-card" />
        <div>
          <div className="mb-14 h-9 animate-pulse rounded-lg bg-card" />
          <CourseGridSkeleton />
        </div>
      </div>
    </>
  );
}
