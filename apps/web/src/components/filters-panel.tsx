import type { SearchFacets } from '@coursehub/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { categoryName, localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { formatter, platformInk } from '@/lib/format';
import {
  first,
  resultsView,
  type SearchParams,
  values,
} from '@/lib/search-params';
import { AutoSubmitForm } from './auto-submit';
import { ChevronDownIcon } from './icons';

export const FILTERS_FORM_ID = 'catalog-filters';

const RATINGS = ['4.5', '4', '3.5'];

/** A collapsible group: a native disclosure, so it opens and closes without JavaScript. */
function Group({
  title,
  open,
  scroll = false,
  children,
}: {
  title: string;
  open: boolean;
  /** Long lists (institutions) scroll inside the panel. */
  scroll?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group border-t border-border">
      <summary className="flex h-12 cursor-pointer list-none items-center justify-between font-bold select-none [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon
          size={18}
          className="text-muted transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <fieldset
        className={`min-w-0 pb-3 ${scroll ? 'max-h-64 overflow-y-auto pr-1' : ''}`}
      >
        <legend className="sr-only">{title}</legend>
        {children}
      </fieldset>
    </details>
  );
}

/** One option; the bar under it is as long as its share of the largest option in the group. */
function Option({
  type = 'checkbox',
  name,
  value,
  label,
  count,
  max,
  checked,
  swatch,
}: {
  type?: 'checkbox' | 'radio';
  name: string;
  value: string;
  label: string;
  count?: number;
  max?: number;
  checked: boolean;
  swatch?: string;
}) {
  const share = count !== undefined && max ? count / max : 0;
  return (
    <label className="relative flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-1 hover:bg-accent-soft/60">
      <input
        type={type}
        name={name}
        value={value}
        defaultChecked={checked}
        className="peer size-[1.125rem] shrink-0"
      />
      {swatch && (
        <span
          aria-hidden
          className="size-2.5 shrink-0 rounded-[2px]"
          style={{ background: swatch }}
        />
      )}
      <span
        className="min-w-0 flex-1 truncate peer-checked:font-bold"
        title={label}
      >
        {label}
      </span>
      {count !== undefined && (
        <span className="text-sm text-muted tabular-nums">{count}</span>
      )}
      {share > 0 && (
        <span
          aria-hidden
          className="absolute bottom-0.5 left-8 h-0.5 rounded-full bg-border-strong/70 peer-checked:bg-accent"
          style={{ width: `calc((100% - 2.5rem) * ${share.toFixed(3)})` }}
        />
      )}
    </label>
  );
}

/**
 * Filters as a GET form: the URL is the state, so results are shareable and work
 * without JS. Counts come from the current search (hidden in the degraded mode);
 * options with no courses are left out unless they are selected.
 */
export function FiltersPanel({
  facets,
  params,
  showCounts,
  locale,
}: {
  facets: SearchFacets;
  params: SearchParams;
  showCounts: boolean;
  locale: Locale;
}) {
  const t = messages[locale].filters;
  const f = formatter(locale);
  const ratings = [
    { value: '', label: t.anyRating },
    ...RATINGS.map((value) => ({
      value,
      label: t.ratingFrom(f.rating(Number(value))),
    })),
  ];
  const selected = (
    key: 'platform' | 'language' | 'level' | 'institution' | 'category',
    value: string,
  ) => values(params, key).includes(value);
  const shown = (
    key: Parameters<typeof selected>[0],
    value: string,
    n: number,
  ) => !showCounts || n > 0 || selected(key, value);
  const count = (n: number) => (showCounts ? n : undefined);
  const maxOf = (counts: number[]) =>
    showCounts ? Math.max(1, ...counts) : undefined;

  // sections always; subsections of a section that is selected or has a selected subsection
  const openSections = new Set(
    facets.categories
      .filter((c) => selected('category', c.slug))
      .map((c) => c.parentSlug ?? c.slug),
  );
  const categories = facets.categories.filter(
    (c) =>
      (c.parentSlug === null || openSections.has(c.parentSlug)) &&
      shown('category', c.slug, c.count),
  );
  const platforms = facets.platforms.filter((p) =>
    shown('platform', p.code, p.count),
  );
  const languages = facets.languages.filter((l) =>
    shown('language', l.value, l.count),
  );
  const levels = facets.levels.filter((l) => shown('level', l.value, l.count));
  const institutions = facets.institutions.filter((i) =>
    shown('institution', i.slug, i.count),
  );
  const q = first(params, 'q');
  const ratingMin = first(params, 'ratingMin') ?? '';
  const priceMin = first(params, 'priceMin');
  const priceMax = first(params, 'priceMax');
  const any = (key: Parameters<typeof values>[1]) =>
    values(params, key).length > 0;

  return (
    <AutoSubmitForm
      id={FILTERS_FORM_ID}
      action={localePath(locale, '/courses')}
      className="text-[0.9375rem]"
    >
      {q && <input type="hidden" name="q" value={q} />}
      {resultsView(params) === 'grid' && (
        <input type="hidden" name="view" value="grid" />
      )}

      <Group title={t.price} open>
        <div className="flex items-center gap-2 px-1 pt-1 pb-2">
          <input
            type="number"
            name="priceMin"
            min={0}
            inputMode="numeric"
            placeholder={t.priceFromPlaceholder}
            defaultValue={priceMin}
            aria-label={t.priceFrom}
            className="h-10 w-full min-w-0 rounded-lg border border-border-strong bg-card px-3 tabular-nums focus:border-accent"
          />
          <span aria-hidden className="text-muted">
            –
          </span>
          <input
            type="number"
            name="priceMax"
            min={0}
            inputMode="numeric"
            placeholder={t.priceToPlaceholder(
              f.amount(Math.ceil(facets.priceUah.max)),
            )}
            defaultValue={priceMax}
            aria-label={t.priceTo}
            className="h-10 w-full min-w-0 rounded-lg border border-border-strong bg-card px-3 tabular-nums focus:border-accent"
          />
        </div>
        <Option
          name="free"
          value="true"
          label={t.free}
          count={count(facets.free)}
          checked={first(params, 'free') === 'true'}
        />
        <Option
          name="certificate"
          value="true"
          label={t.certificate}
          count={count(facets.certificate)}
          checked={first(params, 'certificate') === 'true'}
        />
      </Group>

      <Group title={t.platform} open>
        {platforms.map((p) => (
          <Option
            key={p.code}
            name="platform"
            value={p.code}
            label={p.name}
            count={count(p.count)}
            max={maxOf(platforms.map((x) => x.count))}
            checked={selected('platform', p.code)}
            swatch={platformInk(p.code)}
          />
        ))}
      </Group>

      <Group title={t.language} open>
        {languages.map((l) => (
          <Option
            key={l.value}
            name="language"
            value={l.value}
            label={f.language(l.value)}
            count={count(l.count)}
            max={maxOf(languages.map((x) => x.count))}
            checked={selected('language', l.value)}
          />
        ))}
      </Group>

      {categories.length > 0 && (
        <Group title={t.topic} open={any('category')}>
          {categories.map((c) => (
            <div key={c.slug} className={c.parentSlug ? 'pl-6' : undefined}>
              <Option
                name="category"
                value={c.slug}
                label={categoryName(c, locale)}
                count={count(c.count)}
                max={maxOf(categories.map((x) => x.count))}
                checked={selected('category', c.slug)}
              />
            </div>
          ))}
        </Group>
      )}

      <Group title={t.level} open={any('level')}>
        {levels.map((l) => (
          <Option
            key={l.value}
            name="level"
            value={l.value}
            label={messages[locale].levels[l.value]}
            count={count(l.count)}
            max={maxOf(levels.map((x) => x.count))}
            checked={selected('level', l.value)}
          />
        ))}
      </Group>

      {institutions.length > 0 && (
        <Group title={t.institution} open={any('institution')} scroll>
          {institutions.map((i) => (
            <Option
              key={i.slug}
              name="institution"
              value={i.slug}
              label={i.name}
              count={count(i.count)}
              max={maxOf(institutions.map((x) => x.count))}
              checked={selected('institution', i.slug)}
            />
          ))}
        </Group>
      )}

      <Group title={t.rating} open={ratingMin !== ''}>
        {ratings.map((r) => (
          <Option
            key={r.value}
            type="radio"
            name="ratingMin"
            value={r.value}
            label={r.label}
            checked={ratingMin === r.value}
          />
        ))}
      </Group>

      <div className="flex items-center gap-4 border-t border-border pt-4">
        <button
          type="submit"
          className="h-11 rounded-lg bg-accent px-5 font-bold text-accent-foreground transition-opacity hover:opacity-90"
        >
          {t.apply}
        </button>
        <Link
          href={localePath(locale, '/courses')}
          className="text-muted underline hover:text-foreground"
        >
          {t.reset}
        </Link>
      </div>
    </AutoSubmitForm>
  );
}
