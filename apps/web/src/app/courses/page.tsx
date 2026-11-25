import type { CourseSort, SearchFacets } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment, Suspense } from 'react';
import { SortSelect } from '@/components/auto-submit';
import { CourseResults, CourseResultsSkeleton } from '@/components/course-card';
import { FiltersDisclosure } from '@/components/filters-disclosure';
import { FILTERS_FORM_ID, FiltersPanel } from '@/components/filters-panel';
import { CloseIcon, GridIcon, ListIcon } from '@/components/icons';
import { Pagination } from '@/components/pagination';
import { SearchBox } from '@/components/search-box';
import { searchCourses } from '@/lib/api';
import {
  coursesCount,
  formatAmount,
  formatRating,
  languageLabel,
  LEVEL_LABELS,
} from '@/lib/format';
import {
  catalogHref,
  catalogHrefWithout,
  catalogQuery,
  first,
  resultsView,
  type ResultsView,
  type SearchParams,
  values,
} from '@/lib/search-params';

export const metadata: Metadata = { title: 'Каталог курсів' };

export default function CoursesPage({ searchParams }: PageProps<'/courses'>) {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-4">
      <Suspense fallback={<CatalogSkeleton />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const FILTER_KEYS = [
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
] as const;

async function Catalog({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const result = await searchCourses(catalogQuery(params).toString());
  const q = first(params, 'q');
  const view = resultsView(params);
  const sortParam = first(params, 'sort') as CourseSort | undefined;
  // the same default as the API: relevance for a text query, popularity otherwise
  const sort: CourseSort =
    sortParam && (sortParam !== 'relevance' || q)
      ? sortParam
      : q
        ? 'relevance'
        : 'popular';
  // remount the uncontrolled inputs when the URL changes (e.g. "Скинути")
  const formKey = catalogHref(params);
  const chips = activeChips(params, result.facets);

  return (
    <>
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
        {q ? <>Курси за запитом «{q}»</> : catalogTitle(params, result.facets)}
      </h1>

      <div className="mt-5 grid gap-4 lg:grid-cols-[15rem_1fr] lg:gap-x-10">
        <div className="lg:col-start-2">
          <SearchBox key={formKey} defaultValue={q} />
        </div>
        <aside className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <FiltersDisclosure activeCount={chips.length}>
            <Fragment key={formKey}>
              <FiltersPanel
                facets={result.facets}
                params={params}
                showCounts={!result.degraded}
              />
            </Fragment>
          </FiltersDisclosure>
        </aside>

        <section
          className="min-w-0 lg:col-start-2"
          aria-labelledby="results-heading"
        >
          <h2 id="results-heading" className="sr-only">
            Курси
          </h2>
          {chips.length > 0 && (
            <ul className="mb-3 flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <li key={chip.href}>
                  <Link
                    href={chip.href}
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-border-strong bg-card pr-2 pl-3 text-sm transition-colors hover:border-foreground"
                  >
                    {chip.label}
                    <CloseIcon size={16} className="text-muted" />
                    <span className="sr-only">: прибрати фільтр</span>
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={catalogHref(q ? { q } : {}, {}, view)}
                  className="px-2 text-sm text-muted underline hover:text-foreground"
                >
                  Скинути фільтри
                </Link>
              </li>
            </ul>
          )}
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <p className="w-full text-muted sm:mr-auto sm:w-auto">
              <b className="text-foreground">{coursesCount(result.total)}</b>
              {result.correctedQuery ? (
                <>
                  {' '}
                  за запитом{' '}
                  <b className="text-foreground">«{result.correctedQuery}»</b>
                  {' · '}ви ввели «{q}»
                </>
              ) : (
                q && !result.degraded && ' · пошук враховує помилки в словах'
              )}
            </p>
            <SortSelect
              key={formKey}
              form={FILTERS_FORM_ID}
              value={sort}
              withRelevance={Boolean(q)}
            />
            <ViewSwitch params={params} view={view} />
          </div>
          {result.degraded && (
            <p className="mb-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
              Розумний пошук тимчасово недоступний: показуємо прості результати
              без виправлення помилок у запиті.
            </p>
          )}
          {result.items.length > 0 ? (
            <>
              <CourseResults courses={result.items} view={view} />
              <Pagination
                page={result.page}
                total={result.total}
                pageSize={result.pageSize}
                params={params}
              />
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border-strong bg-card px-6 py-12 text-center">
              <p className="text-lg font-bold">Нічого не знайдено</p>
              <p className="mx-auto mt-2 max-w-md text-muted">
                {chips.length > 0
                  ? 'Спробуйте прибрати один із фільтрів вище або '
                  : 'Перевірте запит або '}
                <Link href="/categories" className="text-accent underline">
                  перегляньте теми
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

/** List or grid: two links, so the switch works without JavaScript and keeps the filters. */
function ViewSwitch({
  params,
  view,
}: {
  params: SearchParams;
  view: ResultsView;
}) {
  const options: Array<{
    value: ResultsView;
    label: string;
    Icon: typeof ListIcon;
  }> = [
    { value: 'list', label: 'Список', Icon: ListIcon },
    { value: 'grid', label: 'Сітка', Icon: GridIcon },
  ];
  return (
    <nav
      aria-label="Вигляд результатів"
      className="flex rounded-lg border border-border-strong bg-card p-0.5"
    >
      {options.map(({ value, label, Icon }) => (
        <Link
          key={value}
          href={catalogHref(params, {}, value)}
          aria-current={value === view ? 'true' : undefined}
          className={`flex h-9 items-center gap-1.5 rounded-md px-3 text-sm transition-colors duration-150 ${value === view ? 'bg-accent font-bold text-accent-foreground' : 'text-muted hover:text-foreground'}`}
        >
          <Icon size={18} />
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Each active filter as a chip that removes just it. */
function activeChips(
  params: SearchParams,
  facets: SearchFacets,
): Array<{ label: string; href: string }> {
  const chips: Array<{ label: string; href: string }> = [];
  const add = (
    key: (typeof FILTER_KEYS)[number],
    value: string,
    label: string,
  ) => chips.push({ label, href: catalogHrefWithout(params, key, value) });
  for (const key of FILTER_KEYS) {
    for (const value of values(params, key)) {
      switch (key) {
        case 'platform':
          add(
            key,
            value,
            facets.platforms.find((p) => p.code === value)?.name ?? value,
          );
          break;
        case 'language':
          add(key, value, languageLabel(value));
          break;
        case 'level':
          add(key, value, LEVEL_LABELS[value as keyof typeof LEVEL_LABELS]);
          break;
        case 'category':
          add(
            key,
            value,
            facets.categories.find((c) => c.slug === value)?.name ?? value,
          );
          break;
        case 'institution':
          add(
            key,
            value,
            facets.institutions.find((i) => i.slug === value)?.name ?? value,
          );
          break;
        case 'priceMin':
          add(key, value, `від ${formatAmount(Number(value))} ₴`);
          break;
        case 'priceMax':
          add(key, value, `до ${formatAmount(Number(value))} ₴`);
          break;
        case 'ratingMin':
          add(key, value, `рейтинг від ${formatRating(Number(value))}`);
          break;
        case 'free':
          add(key, value, 'Безкоштовні');
          break;
        case 'certificate':
          add(key, value, 'З сертифікатом');
          break;
      }
    }
  }
  return chips;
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
      <div className="h-9 w-64 animate-pulse rounded-lg bg-border/50" />
      <div className="mt-2 h-5 w-24 animate-pulse rounded bg-border/40" />
      <div className="mt-6 grid gap-4 lg:grid-cols-[15rem_1fr] lg:gap-x-10">
        <div className="hidden h-96 animate-pulse rounded-xl bg-border/30 lg:block" />
        <div>
          <div className="mb-16 h-12 animate-pulse rounded-lg bg-card" />
          <CourseResultsSkeleton view="list" />
        </div>
      </div>
    </>
  );
}
