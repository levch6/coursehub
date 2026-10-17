'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getCompareIds, setCompareIds } from '@/lib/compare-store';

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
      className="text-xs text-muted hover:text-foreground"
    >
      ✕ Прибрати
    </button>
  );
}
