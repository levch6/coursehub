import type { CourseSort, SearchFacets } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';
import { SortSelect } from '@/components/auto-submit';
import { CourseResults } from '@/components/course-card';
import { FiltersDisclosure } from '@/components/filters-disclosure';
import { FILTERS_FORM_ID, FiltersPanel } from '@/components/filters-panel';
import { CloseIcon, GridIcon, ListIcon } from '@/components/icons';
import { Pagination } from '@/components/pagination';
import { SearchBox } from '@/components/search-box';
import { searchCourses } from '@/lib/api';
import { categoryName, localePath, type Locale } from '@/i18n/locales';
import { messages, type Messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { formatter } from '@/lib/format';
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

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].catalog.title };
}

/**
 * The catalog renders before the response starts instead of streaming into a static
 * shell: a browser without JavaScript gets the results and the filter form in the HTML
 * itself (streamed content needs a script to show). Opting out of the instant shell is
 * what allows reading the URL outside <Suspense>.
 */
export const instant = false;

export default function CoursesPage({
  searchParams,
}: PageProps<'/[lang]/courses'>) {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-4">
      <Catalog searchParams={searchParams} />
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
  const locale = await getLocale();
  const t = messages[locale];
  const f = formatter(locale);
  const link = (path: string) => localePath(locale, path);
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
  const chips = activeChips(params, result.facets, locale);

  return (
    <>
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
        {q
          ? t.catalog.forQuery(result.correctedQuery ?? q)
          : catalogTitle(params, result.facets, locale)}
      </h1>

      <div className="mt-5 grid gap-4 lg:grid-cols-[15rem_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-10">
        <div className="lg:col-start-2">
          <SearchBox key={formKey} defaultValue={q} />
        </div>
        <aside className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <FiltersDisclosure activeCount={chips.length} locale={locale}>
            <Fragment key={formKey}>
              <FiltersPanel
                facets={result.facets}
                params={params}
                showCounts={!result.degraded}
                locale={locale}
              />
            </Fragment>
          </FiltersDisclosure>
        </aside>

        <section
          className="min-w-0 lg:col-start-2"
          aria-labelledby="results-heading"
        >
          <h2 id="results-heading" className="sr-only">
            {t.catalog.results}
          </h2>
          {chips.length > 0 && (
            <ul className="mb-3 flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <li key={chip.href}>
                  <Link
                    href={link(chip.href)}
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-border-strong bg-card pr-2 pl-3 text-sm transition-colors hover:border-foreground"
                  >
                    {chip.label}
                    <CloseIcon size={16} className="text-muted" />
                    <span className="sr-only">{t.catalog.removeFilter}</span>
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={link(catalogHref(q ? { q } : {}, {}, view))}
                  className="px-2 text-sm text-muted underline hover:text-foreground"
                >
                  {t.catalog.resetFilters}
                </Link>
              </li>
            </ul>
          )}
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <p className="w-full text-muted sm:mr-auto sm:w-auto">
              <b className="text-foreground">{f.courses(result.total)}</b>
              {result.correctedQuery
                ? t.catalog.corrected(q ?? '')
                : q && !result.degraded && t.catalog.typoTolerant}
            </p>
            <SortSelect
              key={formKey}
              form={FILTERS_FORM_ID}
              value={sort}
              withRelevance={Boolean(q)}
            />
            <ViewSwitch params={params} view={view} t={t} locale={locale} />
          </div>
          {result.degraded && (
            <p className="mb-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
              {t.catalog.degraded}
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
                locale={locale}
              />
            </>
          ) : (
            <div className="rounded-[4px] border border-dashed border-border-strong bg-card px-6 py-12 text-center">
              <p className="text-lg font-bold">{t.catalog.nothing}</p>
              <p className="mx-auto mt-2 max-w-md text-muted">
                {chips.length > 0
                  ? t.catalog.tryRemoving
                  : t.catalog.checkQuery}
                <Link
                  href={link('/categories')}
                  className="text-accent underline"
                >
                  {t.catalog.browseTopics}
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
  t,
  locale,
}: {
  params: SearchParams;
  view: ResultsView;
  t: Messages;
  locale: Locale;
}) {
  const options: Array<{
    value: ResultsView;
    label: string;
    Icon: typeof ListIcon;
  }> = [
    { value: 'list', label: t.catalog.list, Icon: ListIcon },
    { value: 'grid', label: t.catalog.grid, Icon: GridIcon },
  ];
  return (
    <nav
      aria-label={t.catalog.view}
      className="flex rounded-lg border border-border-strong bg-card p-0.5"
    >
      {options.map(({ value, label, Icon }) => (
        <Link
          key={value}
          href={localePath(locale, catalogHref(params, {}, value))}
          aria-current={value === view ? 'true' : undefined}
          className={`flex h-9 items-center gap-1.5 rounded-md px-3 text-sm transition-colors ${value === view ? 'bg-accent font-bold text-accent-foreground' : 'text-muted hover:text-foreground'}`}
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
  locale: Locale,
): Array<{ label: string; href: string }> {
  const t = messages[locale];
  const f = formatter(locale);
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
          add(key, value, f.language(value));
          break;
        case 'level':
          add(key, value, t.levels[value as keyof Messages['levels']]);
          break;
        case 'category':
          {
            const category = facets.categories.find((c) => c.slug === value);
            add(key, value, category ? categoryName(category, locale) : value);
          }
          break;
        case 'institution':
          add(
            key,
            value,
            facets.institutions.find((i) => i.slug === value)?.name ?? value,
          );
          break;
        case 'priceMin':
          add(key, value, t.catalog.priceFrom(f.amount(Number(value))));
          break;
        case 'priceMax':
          add(key, value, t.catalog.priceTo(f.amount(Number(value))));
          break;
        case 'ratingMin':
          add(key, value, t.catalog.ratingFrom(f.rating(Number(value))));
          break;
        case 'free':
          add(key, value, t.filters.free);
          break;
        case 'certificate':
          add(key, value, t.filters.certificate);
          break;
      }
    }
  }
  return chips;
}

/** A topic, platform or institution page is the catalog with one filter set. */
function catalogTitle(
  params: SearchParams,
  facets: SearchFacets,
  locale: Locale,
): string {
  const t = messages[locale].catalog;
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
    if (found) return t.inTopic(categoryName(found, locale));
  }
  if (platform) {
    const found = facets.platforms.find((p) => p.code === platform);
    if (found) return t.onPlatform(found.name);
  }
  if (institution) {
    const found = facets.institutions.find((i) => i.slug === institution);
    if (found) return t.byInstitution(found.name);
  }
  return t.title;
}
