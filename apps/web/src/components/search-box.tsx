'use client';

import type { SearchSuggestions } from '@coursehub/contracts';
import Form from 'next/form';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useLocale, useLocalePath, useMessages } from '@/i18n/client';
import { courseTitle } from '@/i18n/locales';
import { platformInk } from '@/lib/format';
import { SearchIcon } from './icons';

const EMPTY: SearchSuggestions = {
  courses: [],
  institutions: [],
  platforms: [],
};
const DEBOUNCE_MS = 200;
const MIN_LENGTH = 2;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="py-1">
      <div className="px-2 pb-1 text-[0.8125rem] font-bold tracking-wider text-muted uppercase">
        {title}
      </div>
      {children}
    </div>
  );
}

const itemClass =
  'flex min-h-10 items-center justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-accent-soft focus:bg-accent-soft focus:outline-none';

/**
 * GET search into the catalog with suggestions as you type: courses,
 * institutions and platforms. Without JavaScript it is a plain search form.
 */
export function SearchBox({
  defaultValue = '',
  size = 'md',
}: {
  defaultValue?: string;
  size?: 'md' | 'lg';
}) {
  const t = useMessages().search;
  const locale = useLocale();
  const link = useLocalePath();
  const [q, setQ] = useState(defaultValue);
  const [suggestions, setSuggestions] = useState(EMPTY);
  const [open, setOpen] = useState(false);
  const statusId = useId();
  const box = useRef<HTMLDivElement>(null);
  const text = q.trim();

  useEffect(() => {
    if (text.length < MIN_LENGTH) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search/suggest?q=${encodeURIComponent(text)}`,
          { signal: controller.signal },
        );
        if (res.ok) setSuggestions((await res.json()) as SearchSuggestions);
      } catch {
        // aborted by a newer keystroke, or offline: no suggestions
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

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
  const height = size === 'lg' ? 'h-14 text-lg' : 'h-12';

  return (
    <div
      ref={box}
      className="relative w-full"
      onKeyDown={(event) => event.key === 'Escape' && close()}
    >
      <Form
        action={link('/courses')}
        role="search"
        className="flex w-full gap-2"
        onSubmit={close}
      >
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            size={size === 'lg' ? 22 : 20}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            name="q"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            autoComplete="off"
            placeholder={t.placeholder}
            aria-label={t.label}
            aria-describedby={statusId}
            className={`${height} w-full rounded-lg border-[1.5px] border-border-strong bg-card pr-3 ${size === 'lg' ? 'pl-12' : 'pl-11'} shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-colors focus:border-accent`}
          />
        </div>
        <button
          type="submit"
          className={`${height} rounded-lg bg-accent px-5 font-bold text-accent-foreground transition-opacity hover:opacity-90 ${size === 'lg' ? 'sm:px-7' : ''}`}
        >
          {t.submit}
        </button>
      </Form>

      {/* plain links reached with Tab: announced, not posing as an ARIA listbox */}
      <p id={statusId} className="sr-only" aria-live="polite">
        {open && hasSuggestions ? t.announced(suggestionCount) : ''}
      </p>
      {open && hasSuggestions && (
        <div
          aria-label={t.suggestions}
          role="region"
          className="absolute top-full right-0 left-0 z-20 mt-1.5 max-h-96 overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-left shadow-[0_12px_32px_-12px_rgb(0_0_0/0.35)]"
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
                  <span
                    className="flex shrink-0 items-center gap-1.5 text-sm font-bold"
                    style={{ color: platformInk(course.platform.code) }}
                  >
                    <span
                      aria-hidden
                      className="size-2 rounded-[2px] bg-current"
                    />
                    {course.platform.name}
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
                  <span className="shrink-0 text-sm text-muted tabular-nums">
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
                  {platform.name}
                </Link>
              ))}
            </Section>
          )}
        </div>
      )}
    </div>
  );
}
