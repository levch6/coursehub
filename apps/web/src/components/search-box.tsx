'use client';

import type { SearchSuggestions } from '@coursehub/contracts';
import Form from 'next/form';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { PLATFORM_COLORS, pluralUk } from '@/lib/format';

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
      <div className="px-2 pb-1 text-xs font-medium text-muted">{title}</div>
      {children}
    </div>
  );
}

const itemClass =
  'flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent-soft focus:bg-accent-soft focus:outline-none';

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
  const height = size === 'lg' ? 'h-12 text-base' : 'h-9 text-sm';

  return (
    <div
      ref={box}
      className="relative w-full"
      onKeyDown={(event) => event.key === 'Escape' && close()}
    >
      <Form
        action="/courses"
        role="search"
        className="flex w-full gap-2"
        onSubmit={close}
      >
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
          placeholder="Python, дизайн, Coursera, КПІ…"
          aria-label="Пошук курсів"
          aria-describedby={statusId}
          className={`${height} min-w-0 flex-1 rounded-lg border border-border bg-card px-3 outline-none focus:border-accent`}
        />
        <button
          type="submit"
          className={`${height} rounded-lg bg-accent px-4 font-medium text-accent-foreground hover:opacity-90`}
        >
          Знайти
        </button>
      </Form>

      {/* plain links reached with Tab: announced, not posing as an ARIA listbox */}
      <p id={statusId} className="sr-only" aria-live="polite">
        {open && hasSuggestions
          ? `${suggestionCount} ${pluralUk(suggestionCount, 'підказка', 'підказки', 'підказок')}, перейдіть до них клавішею Tab`
          : ''}
      </p>
      {open && hasSuggestions && (
        <div
          aria-label="Підказки"
          role="region"
          className="absolute top-full right-0 left-0 z-20 mt-1 max-h-96 overflow-y-auto rounded-lg border border-border bg-card p-1 text-left shadow-lg"
        >
          {shown.courses.length > 0 && (
            <Section title="Курси">
              {shown.courses.map((course) => (
                <Link
                  key={course.id}
                  href={`/courses/${course.id}`}
                  onClick={close}
                  className={itemClass}
                >
                  <span className="min-w-0 truncate">{course.title}</span>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
                    <span
                      aria-hidden
                      className="size-2 rounded-full"
                      style={{
                        background: PLATFORM_COLORS[course.platform.code],
                      }}
                    />
                    {course.platform.name}
                  </span>
                </Link>
              ))}
            </Section>
          )}
          {shown.institutions.length > 0 && (
            <Section title="Заклади">
              {shown.institutions.map((institution) => (
                <Link
                  key={institution.slug}
                  href={`/courses?institution=${institution.slug}`}
                  onClick={close}
                  className={itemClass}
                >
                  <span className="min-w-0 truncate">{institution.name}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {institution.count}
                  </span>
                </Link>
              ))}
            </Section>
          )}
          {shown.platforms.length > 0 && (
            <Section title="Платформи">
              {shown.platforms.map((platform) => (
                <Link
                  key={platform.code}
                  href={`/courses?platform=${platform.code}`}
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
