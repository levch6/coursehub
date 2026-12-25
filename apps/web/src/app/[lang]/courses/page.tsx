import type { CourseSort, SearchFacets } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from '@/components/link';
import { Fragment } from 'react';
import { Decode } from '@/components/ascii';
import { SortSelect } from '@/components/auto-submit';
import { CatalogEcho } from '@/components/catalog-echo';
import { CourseResults } from '@/components/course-card';
import { FiltersDisclosure } from '@/components/filters-disclosure';
import { FILTERS_FORM_ID, FiltersPanel } from '@/components/filters-panel';
import { AlertIcon, CloseIcon, GridIcon, ListIcon } from '@/components/icons';
import { Pagination } from '@/components/pagination';
import { SearchBox } from '@/components/search-box';
import { searchCourses } from '@/lib/api';
import {
  categoryName,
  localePath,
  platformName,
  type Locale,
} from '@/i18n/locales';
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
import { languageAlternates } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: messages[locale].catalog.title,
    description: messages[locale].catalog.description,
    alternates: languageAlternates(locale, '/courses'),
  };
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
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-4 sm:px-6">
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

  const lastPage = Math.ceil(result.total / result.pageSize);
  const heading = q
    ? t.catalog.forQuery(result.correctedQuery ?? q)
    : catalogTitle(params, result.facets, locale);

  return (
    <div className="grid gap-5 lg:grid-cols-[15.5rem_1fr] lg:gap-x-12">
      {/* the side padding holds the options' hover bleed: the rail scrolls only down */}
      <aside
        id="filters"
        className="min-w-0 lg:sticky lg:top-[5.5rem] lg:max-h-[calc(100vh-7rem)] lg:-mx-2 lg:self-start lg:scroll-pb-12 lg:overflow-x-hidden lg:overflow-y-auto lg:pr-3 lg:pl-2"
      >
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
        {/* the rail fades out at its lower edge while there is more below; at the end
            the fade lies over its own empty height */}
        <div
          aria-hidden
          className="pointer-events-none sticky bottom-0 -mx-2 hidden h-12 bg-linear-to-t from-background to-transparent lg:block"
        />
      </aside>

      <section className="min-w-0" aria-labelledby="catalog-heading">
        <SearchBox key={formKey} defaultValue={q} />
        {q && (
          <CatalogEcho key={q} typed={q} fixed={result.correctedQuery ?? q} />
        )}
        <div
          className={`flex flex-wrap items-end gap-x-4 gap-y-3 ${q ? 'mt-3' : 'mt-7'}`}
        >
          <h1
            id="catalog-heading"
            className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] sm:text-[2rem]"
          >
            {heading}
          </h1>
          <div className="flex items-center gap-2 sm:ml-auto">
            <SortSelect
              key={formKey}
              form={FILTERS_FORM_ID}
              value={sort}
              withRelevance={Boolean(q)}
            />
            <ViewSwitch params={params} view={view} t={t} locale={locale} />
          </div>
        </div>
        <p className="mt-2 text-sm text-dim">
          <b className="font-medium text-foreground">
            {f.courses(result.total)}
          </b>
          {result.correctedQuery
            ? t.catalog.corrected(q ?? '')
            : q && !result.degraded && t.catalog.typoTolerant}
        </p>
        {chips.length > 0 && (
          <ul className="mt-4 flex flex-wrap items-center gap-2">
            {chips.map((chip) => (
              <li key={chip.href}>
                <Link
                  href={link(chip.href)}
                  className="flex h-8 items-center gap-1.5 rounded-full border border-line-2 pr-2 pl-3 text-sm text-muted transition-colors hover:border-line-3 hover:text-foreground"
                >
                  {chip.label}
                  <CloseIcon size={14} className="text-dim" />
                  <span className="sr-only">{t.catalog.removeFilter}</span>
                </Link>
              </li>
            ))}
            <li>
              <Link
                href={link(catalogHref(q ? { q } : {}, {}, view))}
                className="px-1.5 text-sm text-muted underline underline-offset-4 hover:text-foreground"
              >
                {t.catalog.resetFilters}
              </Link>
            </li>
          </ul>
        )}
        {result.degraded && (
          <p className="mt-4 flex gap-2.5 rounded-xl border border-line-2 bg-surface px-4 py-3 text-sm">
            <AlertIcon size={18} className="mt-0.5 shrink-0" />
            {t.catalog.degraded}
          </p>
        )}
        <h2 className="sr-only">{t.catalog.results}</h2>
        <div className="mt-5">
          {result.items.length > 0 ? (
            <>
              <Decode token={formKey} selector="[data-decode]">
                <CourseResults courses={result.items} view={view} />
              </Decode>
              <Pagination
                page={result.page}
                total={result.total}
                pageSize={result.pageSize}
                params={params}
                locale={locale}
              />
            </>
          ) : result.total > 0 ? (
            // an address past the last page: courses were found, just not here
            <div className="rounded-2xl border border-dashed border-line-3 px-6 py-14 text-center">
              <p className="text-lg font-semibold">
                {t.catalog.noPage(result.page)}
              </p>
              <p className="mt-2 text-muted">
                <Link
                  href={link(
                    catalogHref(params, {
                      page: lastPage > 1 ? String(lastPage) : undefined,
                    }),
                  )}
                  className="text-foreground underline underline-offset-4"
                >
                  {t.catalog.toLastPage(lastPage)}
                </Link>
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line-3 px-6 py-14 text-center">
              <p className="text-lg font-semibold">{t.catalog.nothing}</p>
              <p className="mx-auto mt-2 max-w-md text-muted">
                {chips.length > 0
                  ? t.catalog.tryRemoving
                  : t.catalog.checkQuery}
                <Link
                  href={link('/categories')}
                  className="text-foreground underline underline-offset-4"
                >
                  {t.catalog.browseTopics}
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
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
      className="flex rounded-lg border border-line-2 p-0.5"
    >
      {options.map(({ value, label, Icon }) => (
        <Link
          key={value}
          href={localePath(locale, catalogHref(params, {}, value))}
          aria-current={value === view ? 'true' : undefined}
          title={label}
          className={`grid h-8 w-9 place-items-center rounded-md transition-colors ${value === view ? 'bg-surface-3 text-foreground' : 'text-dim hover:text-foreground'}`}
        >
          <Icon size={16} />
          <span className="sr-only">{label}</span>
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
        case 'platform': {
          const platform = facets.platforms.find((p) => p.code === value);
          add(key, value, platform ? platformName(platform, locale) : value);
          break;
        }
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
    if (found) return t.onPlatform(platformName(found, locale));
  }
  if (institution) {
    const found = facets.institutions.find((i) => i.slug === institution);
    if (found) return t.byInstitution(found.name);
  }
  return t.title;
}
