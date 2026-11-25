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
          ? `relative z-10 grid size-11 place-items-center rounded-lg border transition-colors duration-150 disabled:opacity-40 ${selected ? 'border-accent bg-accent text-accent-foreground' : 'border-border bg-card text-muted hover:border-foreground hover:text-foreground'}`
          : `flex h-12 w-full items-center justify-center gap-2 rounded-lg border px-3 font-bold transition-colors duration-150 disabled:opacity-40 ${selected ? 'border-accent bg-accent-soft text-accent' : 'border-border-strong hover:border-foreground'}`
      }
    >
      {selected ? <CheckIcon size={20} /> : <CompareIcon size={20} />}
      {variant === 'full' && (selected ? 'У порівнянні' : 'Порівняти')}
    </button>
  );
}

/** Floating bar with the picked courses; hidden on the comparison page itself. */
export function CompareBar() {
  const ids = useCompareIds();
  const pathname = usePathname();
  if (ids.length === 0 || pathname === '/compare') return null;
  return (
    <>
      {/* keeps the footer and the last row out from under the bar */}
      <div aria-hidden className="h-20" />
      <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
        <div className="flex items-center gap-2 rounded-xl bg-shell py-2 pr-2 pl-4 text-shell-foreground shadow-[0_8px_24px_-8px_rgb(0_0_0/0.45)]">
          <span className="flex items-center gap-2 text-sm">
            <CompareIcon size={18} className="text-shell-muted" />
            <span>
              У порівнянні <b>{ids.length}</b> з {COMPARE_LIMIT}
            </span>
          </span>
          <Link
            href={`/compare?ids=${ids.join(',')}`}
            className="ml-2 flex h-10 items-center rounded-lg bg-shell-foreground px-4 text-sm font-bold text-shell transition-opacity hover:opacity-90"
          >
            Порівняти
          </Link>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="h-10 rounded-lg px-3 text-sm text-shell-muted transition-colors hover:text-shell-foreground"
          >
            Очистити
          </button>
        </div>
      </div>
    </>
  );
}
