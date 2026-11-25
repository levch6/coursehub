'use client';

import type { PriceDropSimulation } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client-api';
import { formatUah } from '@/lib/format';

const PERCENT = 20;

/**
 * The control example on live data (admins only): the course's price drops by
 * 20 % as if a sync had seen it, so wishlists get the usual price-drop letter;
 * the platform's next sync brings the real price back.
 */
export function SimulatePriceDrop({ courseId }: { courseId: number }) {
  const router = useRouter();
  const [state, setState] = useState<{
    pending: boolean;
    done?: PriceDropSimulation;
    error?: string;
  }>({ pending: false });

  return (
    <section className="mt-5 border-t border-border pt-4 text-sm">
      <h2 className="font-bold">Контрольний приклад</h2>
      <p className="mt-1 text-muted">
        Ціна знизиться на {PERCENT}% так, ніби це побачила синхронізація, і ті,
        хто стежить за курсом, отримають лист. Щоб побачити лист самому, спершу
        додайте курс в обране. Наступна синхронізація платформи поверне справжню
        ціну.
      </p>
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
        className="mt-3 h-9 w-full rounded-lg border border-border-strong bg-card px-3 font-bold transition-colors hover:border-foreground disabled:opacity-50"
      >
        {state.pending ? 'Знижуємо…' : `Імітувати зниження ціни на ${PERCENT}%`}
      </button>
      <p role="status" className="mt-2 text-muted">
        {state.done &&
          `${formatUah(state.done.oldPriceUah)} → ${formatUah(state.done.newPriceUah)}. ` +
            (state.done.watchers > 0
              ? `Стежать зі сповіщеннями: ${state.done.watchers}; листи йдуть за їхнім розкладом.`
              : 'Ніхто не стежить за цим курсом зі сповіщеннями, тож листа не буде.')}
      </p>
      {state.error && (
        <p role="alert" className="mt-2 text-danger">
          {state.error}
        </p>
      )}
    </section>
  );
}
