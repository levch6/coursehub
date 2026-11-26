'use client';

import { COMPARE_LIMIT } from '@coursehub/contracts';
import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { useLocalePath, useMessages, usePagePath } from '@/i18n/client';
import {
  getCompareIds,
  getServerCompareIds,
  setCompareIds,
  subscribeCompare,
} from '@/lib/compare-store';
import { CheckIcon, CompareIcon } from './icons';

const useCompareIds = () =>
  useSyncExternalStore(subscribeCompare, getCompareIds, getServerCompareIds);

export function CompareToggle({
  courseId,
  variant = 'icon',
}: {
  courseId: number;
  variant?: 'icon' | 'full';
}) {
  const t = useMessages().compare;
  const ids = useCompareIds();
  const selected = ids.includes(courseId);
  const full = !selected && ids.length >= COMPARE_LIMIT;
  const label = selected ? t.remove : full ? t.full(COMPARE_LIMIT) : t.add;

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={variant === 'icon' ? label : undefined}
      title={label}
      disabled={full}
      onClick={() =>
        setCompareIds(
          selected ? ids.filter((id) => id !== courseId) : [...ids, courseId],
        )
      }
      className={
        variant === 'icon'
          ? `relative z-10 grid size-10 place-items-center rounded-lg border transition-colors disabled:opacity-40 ${selected ? 'border-foreground bg-foreground text-background' : 'border-line-2 text-muted hover:border-line-3 hover:text-foreground'}`
          : `flex h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 font-medium transition-colors disabled:opacity-40 ${selected ? 'border-foreground bg-foreground text-background' : 'border-line-2 hover:border-line-3 hover:bg-surface-2'}`
      }
    >
      {selected ? <CheckIcon size={17} /> : <CompareIcon size={17} />}
      {variant === 'full' && (selected ? t.added : t.compare)}
    </button>
  );
}

/** Floating bar with the picked courses; hidden on the comparison page itself. */
export function CompareBar() {
  const t = useMessages().compare;
  const link = useLocalePath();
  const ids = useCompareIds();
  const pathname = usePagePath();
  if (ids.length === 0 || pathname === '/compare') return null;
  return (
    <>
      {/* keeps the footer and the last row out from under the bar */}
      <div aria-hidden className="h-20" />
      <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-line-2 bg-[var(--glass)] py-2 pr-2 pl-4 text-sm shadow-[0_20px_50px_-20px_var(--shadow-deep)] backdrop-blur-md">
          <span aria-hidden className="hidden gap-1 sm:flex">
            {Array.from({ length: COMPARE_LIMIT }, (_, i) => (
              <span
                key={i}
                className={`size-2 rounded-[2px] ${i < ids.length ? 'bg-foreground' : 'bg-line-3'}`}
              />
            ))}
          </span>
          <span>
            {t.inComparison} <b className="font-semibold">{ids.length}</b>{' '}
            {t.ofLimit(COMPARE_LIMIT)}
          </span>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="h-9 rounded-lg border border-line-2 px-3 text-muted transition-colors hover:border-line-3 hover:text-foreground"
          >
            {t.clear}
          </button>
          <Link
            href={`${link('/compare')}?ids=${ids.join(',')}`}
            className="flex h-9 items-center rounded-lg bg-foreground px-3.5 font-medium text-background transition-colors hover:bg-primary-hover"
          >
            {t.compare}
          </Link>
        </div>
      </div>
    </>
  );
}
