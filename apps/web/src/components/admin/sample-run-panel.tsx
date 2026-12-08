'use client';

import { SAMPLE_RUN_DEFAULT, SAMPLE_RUN_MAX } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState, type SubmitEvent } from 'react';
import { useLocalePath, useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';
import { formText } from '@/lib/form';

/**
 * A demo run: a few courses read afresh and written to the catalog, the
 * platform's other courses untouched. Opens the run page with its console.
 */
export function SampleRunPanel({ code }: { code: string }) {
  const router = useRouter();
  const link = useLocalePath();
  const all = useMessages().admin;
  const t = all.sample;
  const [state, setState] = useState<{ pending: boolean; error?: string }>({
    pending: false,
  });

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const sample = Number(
      formText(new FormData(event.currentTarget), 'sample'),
    );
    setState({ pending: true });
    try {
      const { runId } = await api<{ runId: string }>(
        'POST',
        `/admin/platforms/${code}/sync`,
        { sample },
      );
      router.push(link(`/admin/runs/${runId}`));
    } catch (e) {
      setState({ pending: false, error: (e as Error).message });
    }
  }

  return (
    <section className="mt-6 max-w-xl rounded-2xl border border-line bg-surface p-6">
      <h2 className="text-lg font-semibold">{t.heading}</h2>
      <p className="mt-1 text-sm text-muted">{t.intro}</p>
      <form onSubmit={submit} className="mt-4 flex items-end gap-3">
        <label className="block text-sm">
          <span className="mb-1 block text-muted">{t.size}</span>
          <input
            name="sample"
            type="number"
            required
            min={1}
            max={SAMPLE_RUN_MAX}
            defaultValue={SAMPLE_RUN_DEFAULT}
            className="h-9 w-24 rounded-lg border border-line bg-surface px-3 text-sm tabular-nums focus:border-line-3"
          />
        </label>
        <button
          type="submit"
          disabled={state.pending}
          className="h-9 rounded-lg border border-line-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors hover:border-foreground disabled:opacity-50"
        >
          {state.pending ? all.starting : t.run}
        </button>
      </form>
      {state.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {state.error}
        </p>
      )}
    </section>
  );
}
