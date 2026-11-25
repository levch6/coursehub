'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getCompareIds, setCompareIds } from '@/lib/compare-store';
import { CloseIcon } from './icons';

const href = (ids: number[]) =>
  ids.length ? `/compare?ids=${ids.join(',')}` : '/compare';

/** The URL is the source of truth on this page: shared links work; the bar follows it. */
export function SyncCompareIds({ ids }: { ids: number[] }) {
  useEffect(() => setCompareIds(ids), [ids]);
  return null;
}

/** /compare without ids: open the selection kept in this browser, if any. */
export function OpenStoredComparison() {
  const router = useRouter();
  useEffect(() => {
    const ids = getCompareIds();
    if (ids.length > 0) router.replace(href(ids));
  }, [router]);
  return null;
}

export function RemoveFromComparison({
  ids,
  id,
}: {
  ids: number[];
  id: number;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        const rest = ids.filter((other) => other !== id);
        setCompareIds(rest);
        router.replace(href(rest));
      }}
      className="flex h-9 items-center gap-1 text-sm text-muted transition-colors hover:text-foreground"
    >
      <CloseIcon size={16} />
      Прибрати
    </button>
  );
}
