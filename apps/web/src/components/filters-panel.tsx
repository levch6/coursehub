import type { SearchFacets } from '@coursehub/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatUah, languageLabel, LEVEL_LABELS } from '@/lib/format';
import { first, type SearchParams, values } from '@/lib/search-params';
import { AutoSubmitForm } from './auto-submit';

export const FILTERS_FORM_ID = 'catalog-filters';

const RATINGS = [
  { value: '', label: 'Будь-який' },
  { value: '4.5', label: '4,5 і вище' },
  { value: '4', label: '4,0 і вище' },
  { value: '3.5', label: '3,5 і вище' },
];

function Group({
  title,
  scroll = false,
  children,
}: {
  title: string;
  /** Long lists (institutions) scroll inside the panel. */
  scroll?: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0 border-t border-border pt-4">
      <legend className="mb-2 text-sm font-semibold">{title}</legend>
      <div
        className={`space-y-1.5 ${scroll ? 'max-h-56 overflow-y-auto pr-1' : ''}`}
      >
        {children}
      </div>
    </fieldset>
  );
}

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
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type={type}
        name={name}
        value={value}
        defaultChecked={checked}
        className="size-4 accent-accent"
      />
      <span className="min-w-0 flex-1 truncate" title={label}>
        {label}
      </span>
      {count !== undefined && (
        <span className="text-xs text-muted">{count}</span>
      )}
    </label>
  );
}

/**
 * Filters as a GET form: the URL is the state, so results are shareable and work
 * without JS. Counts come from the current search (hidden in the degraded mode).
 */
export function FiltersPanel({
  facets,
  params,
  showCounts,
}: {
  facets: SearchFacets;
  params: SearchParams;
  showCounts: boolean;
}) {
  const selected = (
    key: 'platform' | 'language' | 'level' | 'institution' | 'category',
    value: string,
  ) => values(params, key).includes(value);
  // sections always; subsections of a section that is selected or has a selected subsection
  const openSections = new Set(
    facets.categories
      .filter((c) => selected('category', c.slug))
      .map((c) => c.parentSlug ?? c.slug),
  );
  const categories = facets.categories.filter(
    (c) =>
      (c.parentSlug === null || openSections.has(c.parentSlug)) &&
      (c.count > 0 || selected('category', c.slug)),
  );
  const count = (n: number) => (showCounts ? n : undefined);
  const q = first(params, 'q');
  const ratingMin = first(params, 'ratingMin') ?? '';

  return (
    <AutoSubmitForm
      id={FILTERS_FORM_ID}
      action="/courses"
      className="space-y-4"
    >
      {q && <input type="hidden" name="q" value={q} />}

      <div className="space-y-1.5">
        <Option
          name="free"
          value="true"
          label="Безкоштовні"
          count={count(facets.free)}
          checked={first(params, 'free') === 'true'}
        />
        <Option
          name="certificate"
          value="true"
          label="З сертифікатом"
          count={count(facets.certificate)}
          checked={first(params, 'certificate') === 'true'}
        />
      </div>

      {categories.length > 0 && (
        <Group title="Тема">
          {categories.map((c) => (
            <div key={c.slug} className={c.parentSlug ? 'pl-5' : undefined}>
              <Option
                name="category"
                value={c.slug}
                label={c.name}
                count={count(c.count)}
                checked={selected('category', c.slug)}
              />
            </div>
          ))}
        </Group>
      )}

      <Group title="Платформа">
        {facets.platforms.map((p) => (
          <Option
            key={p.code}
            name="platform"
            value={p.code}
            label={p.name}
            count={count(p.count)}
            checked={selected('platform', p.code)}
          />
        ))}
      </Group>

      <Group title="Мова">
        {facets.languages.map((l) => (
          <Option
            key={l.value}
            name="language"
            value={l.value}
            label={languageLabel(l.value)}
            count={count(l.count)}
            checked={selected('language', l.value)}
          />
        ))}
      </Group>

      <Group title="Рівень">
        {facets.levels.map((l) => (
          <Option
            key={l.value}
            name="level"
            value={l.value}
            label={LEVEL_LABELS[l.value]}
            count={count(l.count)}
            checked={selected('level', l.value)}
          />
        ))}
      </Group>

      {facets.institutions.length > 0 && (
        <Group title="Заклад" scroll>
          {facets.institutions.map((i) => (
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

      <Group title="Рейтинг">
        {RATINGS.map((r) => (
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

      <Group title="Ціна, ₴">
        <div className="flex items-center gap-2">
          <input
            type="number"
            name="priceMin"
            min={0}
            placeholder="від"
            defaultValue={first(params, 'priceMin')}
            aria-label="Ціна від"
            className="h-9 w-full rounded-lg border border-border bg-card px-2 text-sm"
          />
          <span className="text-muted">–</span>
          <input
            type="number"
            name="priceMax"
            min={0}
            placeholder={`до ${formatUah(Math.ceil(facets.priceUah.max))}`}
            defaultValue={first(params, 'priceMax')}
            aria-label="Ціна до"
            className="h-9 w-full rounded-lg border border-border bg-card px-2 text-sm"
          />
        </div>
      </Group>

      <div className="flex items-center gap-3 border-t border-border pt-4">
        <button
          type="submit"
          className="h-9 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:opacity-90"
        >
          Застосувати
        </button>
        <Link
          href="/courses"
          className="text-sm text-muted hover:text-foreground"
        >
          Скинути
        </Link>
      </div>
    </AutoSubmitForm>
  );
}
