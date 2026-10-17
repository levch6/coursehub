'use client';

import { COMPARE_LIMIT } from '@coursehub/contracts';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import {
  getCompareIds,
  getServerCompareIds,
  setCompareIds,
  subscribeCompare,
} from '@/lib/compare-store';

const useCompareIds = () =>
  useSyncExternalStore(subscribeCompare, getCompareIds, getServerCompareIds);

export function CompareToggle({
  courseId,
  variant = 'icon',
}: {
  courseId: number;
  variant?: 'icon' | 'full';
}) {
  const ids = useCompareIds();
  const selected = ids.includes(courseId);
  const full = !selected && ids.length >= COMPARE_LIMIT;
  const label = selected
    ? 'Прибрати з порівняння'
    : full
      ? `У порівнянні вже ${COMPARE_LIMIT} курси`
      : 'Додати до порівняння';

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      title={label}
      disabled={full}
      onClick={() =>
        setCompareIds(
          selected ? ids.filter((id) => id !== courseId) : [...ids, courseId],
        )
      }
      className={
        variant === 'icon'
          ? `relative z-10 flex h-8 items-center justify-center rounded-full border px-2.5 text-xs disabled:opacity-40 ${selected ? 'border-accent bg-accent-soft text-accent' : 'border-border bg-card text-muted hover:border-accent'}`
          : `flex h-11 w-full items-center justify-center rounded-lg border font-medium disabled:opacity-40 ${selected ? 'border-accent bg-accent-soft text-accent' : 'border-border hover:border-accent'}`
      }
    >
      {selected ? '✓ У порівнянні' : '⇄ Порівняти'}
    </button>
  );
}

/** Floating bar with the picked courses; hidden on the comparison page itself. */
export function CompareBar() {
  const ids = useCompareIds();
  const pathname = usePathname();
  if (ids.length === 0 || pathname === '/compare') return null;
  return (
    <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
      <div className="flex items-center gap-3 rounded-full border border-border bg-card px-4 py-2 text-sm shadow-lg">
        <span>
          У порівнянні: {ids.length} з {COMPARE_LIMIT}
        </span>
        <Link
          href={`/compare?ids=${ids.join(',')}`}
          className="rounded-full bg-accent px-3 py-1 font-medium text-accent-foreground hover:opacity-90"
        >
          Порівняти
        </Link>
        <button
          type="button"
          onClick={() => setCompareIds([])}
          className="text-muted hover:text-foreground"
        >
          Очистити
        </button>
      </div>
    </div>
  );
}
