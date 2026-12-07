'use client';

import type { CourseSort } from '@coursehub/contracts';
import { COURSE_SORTS } from '@coursehub/contracts';
import Form from 'next/form';
import type { ChangeEvent, SubmitEvent, ReactNode } from 'react';
import { useMessages } from '@/i18n/client';

/**
 * Keeps the URL clean (no "priceMin=&ratingMin="): empty fields are disabled
 * for the moment the form data is collected, so they are not submitted.
 */
function skipEmptyFields(event: SubmitEvent<HTMLFormElement>) {
  const empty = Array.from(event.currentTarget.elements).filter(
    (el): el is HTMLInputElement | HTMLSelectElement =>
      (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) &&
      !el.disabled &&
      el.value === '' &&
      !(el instanceof HTMLInputElement && el.type === 'checkbox'),
  );
  for (const el of empty) el.disabled = true;
  setTimeout(() => {
    for (const el of empty) el.disabled = false;
  });
}

/**
 * A GET form that re-submits when a checkbox, radio or select changes.
 * Text and number inputs wait for Enter or the submit button.
 */
export function AutoSubmitForm({
  id,
  action,
  className,
  children,
}: {
  id: string;
  action: string;
  className?: string;
  children: ReactNode;
}) {
  const onChange = (event: ChangeEvent<HTMLFormElement>) => {
    const target = event.target as HTMLElement;
    if (
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLInputElement &&
        (target.type === 'checkbox' || target.type === 'radio'))
    ) {
      event.currentTarget.requestSubmit();
    }
  };
  return (
    <Form
      id={id}
      action={action}
      className={className}
      onChange={onChange}
      onSubmit={skipEmptyFields}
    >
      {children}
    </Form>
  );
}

/** Sort control placed outside the filter form but submitted with it (`form` attribute). */
export function SortSelect({
  form,
  value,
  withRelevance,
}: {
  form: string;
  value: CourseSort;
  /** Relevance only makes sense for a text query. */
  withRelevance: boolean;
}) {
  const t = useMessages();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only text-dim sm:not-sr-only">{t.filters.sort}</span>
      <select
        name="sort"
        form={form}
        defaultValue={value}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="h-9 rounded-lg border border-line-2 bg-surface px-3 text-sm transition-colors focus:border-line-3"
      >
        {COURSE_SORTS.filter(
          (sort) => withRelevance || sort !== 'relevance',
        ).map((sort) => (
          <option key={sort} value={sort}>
            {t.sorts[sort]}
          </option>
        ))}
      </select>
      {/* without JavaScript a select cannot submit itself */}
      <noscript>
        <button
          type="submit"
          form={form}
          className="h-9 rounded-lg border border-line-2 bg-surface px-3 text-sm font-medium transition-colors hover:bg-surface-2"
        >
          {t.filters.showSorted}
        </button>
      </noscript>
    </label>
  );
}
