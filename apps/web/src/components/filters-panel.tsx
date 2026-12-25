import type { SearchFacets } from '@coursehub/contracts';
import Link from './link';
import type { ReactNode } from 'react';
import {
  categoryName,
  localePath,
  platformName,
  type Locale,
} from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { formatter } from '@/lib/format';
import { byName, topicList } from '@/lib/order';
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

/** Without the browser's arrows: they take the room of the largest price. */
const PRICE_FIELD =
  'h-11 w-full min-w-0 [appearance:textfield] rounded-lg border border-line-2 bg-surface px-3 text-sm tabular-nums transition-colors focus:border-line-3 lg:h-9 [&::-webkit-inner-spin-button]:appearance-none';

/** Languages shown at once, the most frequent first; the rest fold behind "N more". */
const LANGUAGES_SHOWN = 4;

/** A collapsible group: a native disclosure, so it opens and closes without JavaScript. */
function Group({
  title,
  open,
  scroll = false,
  children,
}: {
  title: string;
  open: boolean;
  /** Long lists (institutions) scroll inside the panel; the padding holds the options' bleed. */
  scroll?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group/section border-t border-line">
      <summary className="flex h-11 cursor-pointer list-none items-center justify-between font-medium select-none [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon
          size={18}
          className="text-dim transition-transform duration-200 group-open/section:rotate-180"
        />
      </summary>
      <fieldset
        className={`min-w-0 pb-3 ${scroll ? '-mx-2 max-h-64 overflow-x-hidden overflow-y-auto px-2' : ''}`}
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
  checked,
}: {
  type?: 'checkbox' | 'radio';
  name: string;
  value: string;
  label: string;
  count?: number;
  checked: boolean;
}) {
  return (
    <label className="relative -mx-2 flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-muted transition-colors hover:bg-surface-2 hover:text-foreground has-[:checked]:text-foreground lg:min-h-[2.125rem]">
      <input
        type={type}
        name={name}
        value={value}
        defaultChecked={checked}
        className="box peer"
      />
      <span
        className="min-w-0 flex-1 truncate peer-checked:font-medium"
        title={label}
      >
        {label}
      </span>
      {count !== undefined && (
        <span className="font-mono text-xs text-dim tabular-nums">{count}</span>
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

  // sections always; subsections of a section that is selected or has a selected subsection
  const openSections = new Set(
    facets.categories
      .filter((c) => selected('category', c.slug))
      .map((c) => c.parentSlug ?? c.slug),
  );
  const categories = topicList(facets.categories, locale).filter(
    (c) =>
      (c.parentSlug === null || openSections.has(c.parentSlug)) &&
      shown('category', c.slug, c.count),
  );
  const platforms = facets.platforms
    .filter((p) => shown('platform', p.code, p.count))
    .toSorted(byName((p) => platformName(p, locale), locale));
  const languages = facets.languages.filter((l) =>
    shown('language', l.value, l.count),
  );
  // folding a single language would take the room it needs
  const languagesShown =
    languages.length > LANGUAGES_SHOWN + 1 ? LANGUAGES_SHOWN : languages.length;
  const languageOption = (l: SearchFacets['languages'][number]) => (
    <Option
      key={l.value}
      name="language"
      value={l.value}
      label={f.language(l.value)}
      count={count(l.count)}
      checked={selected('language', l.value)}
    />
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
            className={PRICE_FIELD}
          />
          <span aria-hidden className="text-dim">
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
            className={PRICE_FIELD}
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
            label={platformName(p, locale)}
            count={count(p.count)}
            checked={selected('platform', p.code)}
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
                checked={selected('category', c.slug)}
              />
            </div>
          ))}
        </Group>
      )}

      <Group title={t.language} open>
        {languages.slice(0, languagesShown).map(languageOption)}
        {languages.length > languagesShown && (
          <details
            open={languages
              .slice(languagesShown)
              .some((l) => selected('language', l.value))}
            className="group/more"
          >
            <summary className="-mx-2 flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-lg px-2 text-muted transition-colors select-none hover:bg-surface-2 hover:text-foreground lg:min-h-[2.125rem] [&::-webkit-details-marker]:hidden">
              <ChevronDownIcon
                size={16}
                className="text-dim transition-transform duration-200 group-open/more:rotate-180"
              />
              {t.more(languages.length - languagesShown)}
            </summary>
            {languages.slice(languagesShown).map(languageOption)}
          </details>
        )}
      </Group>

      <Group title={t.level} open={any('level')}>
        {levels.map((l) => (
          <Option
            key={l.value}
            name="level"
            value={l.value}
            label={messages[locale].levels[l.value]}
            count={count(l.count)}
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

      <div className="flex items-center gap-4 border-t border-line pt-4">
        <button
          type="submit"
          className="h-10 rounded-lg bg-foreground px-4 font-medium text-background transition-colors hover:bg-primary-hover"
        >
          {t.apply}
        </button>
        <Link
          href={localePath(locale, '/courses')}
          className="text-sm text-muted underline underline-offset-4 hover:text-foreground"
        >
          {t.reset}
        </Link>
      </div>
    </AutoSubmitForm>
  );
}
