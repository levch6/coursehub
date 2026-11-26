'use client';

import type { PriceDropSimulation } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useLocale, useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';
import { formatter } from '@/lib/format';

const PERCENT = 20;

/**
 * The control example on live data (admins only): the course's price drops by
 * 20 % as if a sync had seen it, so wishlists get the usual price-drop letter;
 * the platform's next sync brings the real price back.
 */
export function SimulatePriceDrop({ courseId }: { courseId: number }) {
  const router = useRouter();
  const locale = useLocale();
  const t = useMessages().admin.simulate;
  const uah = formatter(locale).uah;
  const [state, setState] = useState<{
    pending: boolean;
    done?: PriceDropSimulation;
    error?: string;
  }>({ pending: false });

  return (
    <section className="mt-5 border-t border-line pt-4 text-sm">
      <h2 className="font-semibold">{t.heading}</h2>
      <p className="mt-1 text-muted">{t.intro(PERCENT)}</p>
      <button
        type="button"
        disabled={state.pending}
        onClick={async () => {
          setState({ pending: true });
          try {
            const done = await api<PriceDropSimulation>(
              'POST',
              `/admin/courses/${courseId}/price-drop`,
              { percent: PERCENT },
            );
            setState({ pending: false, done });
            router.refresh();
          } catch (e) {
            setState({ pending: false, error: (e as Error).message });
          }
        }}
        className="mt-3 h-9 w-full rounded-lg border border-line-2 bg-surface px-3 font-semibold transition-colors hover:border-foreground disabled:opacity-50"
      >
        {state.pending ? t.pending : t.button(PERCENT)}
      </button>
      <p role="status" className="mt-2 text-muted">
        {state.done &&
          `${uah(state.done.oldPriceUah)} → ${uah(state.done.newPriceUah)}. ` +
            (state.done.watchers > 0
              ? t.watchers(state.done.watchers)
              : t.noWatchers)}
      </p>
      {state.error && (
        <p role="alert" className="mt-2 text-danger">
          {state.error}
        </p>
      )}
    </section>
  );
}
