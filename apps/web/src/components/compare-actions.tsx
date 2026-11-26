'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useLocalePath, useMessages } from '@/i18n/client';
import { getCompareIds, setCompareIds } from '@/lib/compare-store';
import { CloseIcon } from './icons';

/** The comparison page for these ids; `base` is /compare in the page's language. */
const href = (base: string, ids: number[]) =>
  ids.length ? `${base}?ids=${ids.join(',')}` : base;

/** The URL is the source of truth on this page: shared links work; the bar follows it. */
export function SyncCompareIds({ ids }: { ids: number[] }) {
  useEffect(() => setCompareIds(ids), [ids]);
  return null;
}

/** /compare without ids: open the selection kept in this browser, if any. */
export function OpenStoredComparison() {
  const router = useRouter();
  const base = useLocalePath()('/compare');
  useEffect(() => {
    const ids = getCompareIds();
    if (ids.length > 0) router.replace(href(base, ids));
  }, [router, base]);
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
  const base = useLocalePath()('/compare');
  const t = useMessages().compare;
  return (
    <button
      type="button"
      onClick={() => {
        const rest = ids.filter((other) => other !== id);
        setCompareIds(rest);
        router.replace(href(base, rest));
      }}
      className="flex h-9 items-center gap-1 text-sm text-muted transition-colors hover:text-foreground"
    >
      <CloseIcon size={16} />
      {t.removeOne}
    </button>
  );
}
