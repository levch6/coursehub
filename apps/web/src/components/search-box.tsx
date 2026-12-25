'use client';

import type { SearchSuggestions } from '@coursehub/contracts';
import Form from 'next/form';
import Link from './link';
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useLocale, useLocalePath, useMessages } from '@/i18n/client';
import { courseTitle, platformName } from '@/i18n/locales';
import { SearchIcon } from './icons';

const EMPTY: SearchSuggestions = {
  courses: [],
  institutions: [],
  platforms: [],
};
const DEBOUNCE_MS = 200;
const NARROW = '(max-width: 639px)';
const watchNarrow = (change: () => void) => {
  const query = matchMedia(NARROW);
  query.addEventListener('change', change);
  return () => query.removeEventListener('change', change);
};
const MIN_LENGTH = 2;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="py-1">
      <div className="px-2 pb-1 text-xs font-medium text-dim">{title}</div>
      {children}
    </div>
  );
}

/** The field's height, corners and room for the icon and the "/" hint. */
const FIELD = {
  sm: 'h-11 rounded-xl pr-4 pl-9 sm:h-9 sm:rounded-[10px] sm:pr-9 sm:text-sm',
  md: 'h-11 rounded-xl pr-4 pl-11',
  lg: 'h-[52px] rounded-xl pr-4 pl-11 sm:pr-12',
};

const itemClass =
  'flex min-h-10 items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none';

/**
 * GET search into the catalog with suggestions as you type: courses,
 * institutions and platforms. Without JavaScript it is a plain search form.
 */
export function SearchBox({
  defaultValue = '',
  size = 'md',
  demo,
  stack = false,
  onQueryChange,
  onFocus,
}: {
  defaultValue?: string;
  /** sm: the site header's field, without a button; Enter searches. */
  size?: 'sm' | 'md' | 'lg';
  /**
   * A value shown in the field until the visitor types (the home page's demo query):
   * it asks for no suggestions, and focusing the field selects it, so the first key
   * replaces it.
   */
  demo?: string;
  /** The button under the field on phones (narrow containers). */
  stack?: boolean;
  /** Each keystroke, for a page that echoes the query (the home page). */
  onQueryChange?: (q: string) => void;
  onFocus?: () => void;
}) {
  const { search: t, nav } = useMessages();
  const locale = useLocale();
  const link = useLocalePath();
  const [q, setQ] = useState(defaultValue);
  const [typed, setTyped] = useState(false);
  // phones get a shorter hint, so it is not cut mid-word
  const narrow = useSyncExternalStore(
    watchNarrow,
    () => matchMedia(NARROW).matches,
    () => false,
  );
  if (demo !== undefined && !typed && q !== demo) setQ(demo);
  const [suggestions, setSuggestions] = useState(EMPTY);
  const [open, setOpen] = useState(false);
  const statusId = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const text = q.trim();

  // what the visitor did before the scripts arrived is in the field only: without this the
  // next render would write the state over it
  const takeOver = useEffectEvent(() => {
    const field = input.current;
    if (!field) return;
    if (document.activeElement === field) onFocus?.();
    if (field.value === q) return;
    setTyped(true);
    setQ(field.value);
    onQueryChange?.(field.value);
  });
  useLayoutEffect(() => takeOver(), []);

  useEffect(() => {
    if (text.length < MIN_LENGTH || (demo !== undefined && !typed)) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const res = await fetch(
          `/api/search/suggest?q=${encodeURIComponent(text)}`,
          { signal: controller.signal },
        );
        if (res.ok) setSuggestions((await res.json()) as SearchSuggestions);
      } catch {
        // aborted by a newer keystroke, or offline: no suggestions
      }
    };
    const timer = setTimeout(() => void load(), DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, typed, demo]);

  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, []);

  const shown = text.length >= MIN_LENGTH ? suggestions : EMPTY;
  const suggestionCount =
    shown.courses.length + shown.institutions.length + shown.platforms.length;
  const hasSuggestions = suggestionCount > 0;
  const close = () => setOpen(false);
  const field = FIELD[size];
  const hint = narrow ? t.placeholderShort : t.placeholder;

  return (
    <div
      ref={box}
      className="relative w-full"
      onKeyDown={(event) => event.key === 'Escape' && close()}
    >
      <Form
        action={link('/courses')}
        role="search"
        className={`flex w-full gap-2 ${stack ? 'flex-col sm:flex-row' : ''}`}
        onSubmit={close}
      >
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            size={size === 'sm' ? 16 : 18}
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-dim ${size === 'sm' ? 'left-3' : 'left-4'}`}
          />
          <input
            ref={input}
            type="search"
            name="q"
            value={q}
            onChange={(event) => {
              setTyped(true);
              setQ(event.target.value);
              onQueryChange?.(event.target.value);
              setOpen(true);
            }}
            onFocus={(event) => {
              onFocus?.();
              if (demo !== undefined && !typed) event.currentTarget.select();
              else setOpen(true);
            }}
            autoComplete="off"
            placeholder={size === 'sm' ? nav.searchPlaceholder : hint}
            aria-label={t.label}
            aria-describedby={statusId}
            data-search
            className={`${field} w-full border border-line-2 bg-surface transition-[border-color,box-shadow] focus:border-line-3 focus:shadow-[0_0_0_4px_var(--glow)] [&::-webkit-search-cancel-button]:hidden`}
          />
          {size !== 'md' && (
            // the "/" shortcut (site-nav.tsx) puts the cursor here
            <kbd
              className={`pointer-events-none absolute top-1/2 hidden -translate-y-1/2 rounded-md border border-line-2 px-1.5 font-mono text-[11px] text-dim ${size === 'sm' ? 'right-2 sm:block' : 'right-3.5 sm:block'}`}
            >
              /
            </kbd>
          )}
        </div>
        {size !== 'sm' && (
          <button
            type="submit"
            className={`rounded-xl bg-foreground px-5 font-medium text-background transition-[background-color,transform] hover:bg-primary-hover active:scale-[0.97] ${size === 'lg' ? 'h-[52px] sm:px-6' : 'h-11'}`}
          >
            {t.submit}
          </button>
        )}
      </Form>

      {/* plain links reached with Tab: announced, not posing as an ARIA listbox */}
      <p id={statusId} className="sr-only" aria-live="polite">
        {open && hasSuggestions ? t.announced(suggestionCount) : ''}
      </p>
      {open && hasSuggestions && (
        <div
          aria-label={t.suggestions}
          role="region"
          className="absolute top-full right-0 left-0 z-30 mt-2 max-h-96 overflow-y-auto rounded-xl border border-line-2 bg-surface p-1.5 text-left shadow-[0_20px_50px_-20px_var(--shadow-deep)]"
        >
          {shown.courses.length > 0 && (
            <Section title={t.courses}>
              {shown.courses.map((course) => (
                <Link
                  key={course.id}
                  href={link(`/courses/${course.id}`)}
                  onClick={close}
                  className={itemClass}
                >
                  <span className="min-w-0 truncate">
                    {courseTitle(course, locale)}
                  </span>
                  <span className="shrink-0 text-sm text-dim">
                    {platformName(course.platform, locale)}
                  </span>
                </Link>
              ))}
            </Section>
          )}
          {shown.institutions.length > 0 && (
            <Section title={t.institutions}>
              {shown.institutions.map((institution) => (
                <Link
                  key={institution.slug}
                  href={`${link('/courses')}?institution=${institution.slug}`}
                  onClick={close}
                  className={itemClass}
                >
                  <span className="min-w-0 truncate">{institution.name}</span>
                  <span className="shrink-0 font-mono text-xs text-dim tabular-nums">
                    {institution.count}
                  </span>
                </Link>
              ))}
            </Section>
          )}
          {shown.platforms.length > 0 && (
            <Section title={t.platforms}>
              {shown.platforms.map((platform) => (
                <Link
                  key={platform.code}
                  href={`${link('/courses')}?platform=${platform.code}`}
                  onClick={close}
                  className={itemClass}
                >
                  {platformName(platform, locale)}
                </Link>
              ))}
            </Section>
          )}
        </div>
      )}
    </div>
  );
}
