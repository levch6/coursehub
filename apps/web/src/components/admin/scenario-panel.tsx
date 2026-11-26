'use client';

import type { FixtureScenario } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useLocalePath, useMessages } from '@/i18n/client';
import { api } from '@/lib/client-api';

const SCENARIOS: FixtureScenario[] = [
  'price-drop',
  'errors',
  'empty',
  'shrink',
];

/**
 * Demo scenarios for the defense: the source's demo data replayed as if the
 * platform misbehaved. The scraper node refuses them for sources read live.
 */
export function ScenarioPanel({ code, live }: { code: string; live: boolean }) {
  const router = useRouter();
  const link = useLocalePath();
  const all = useMessages().admin;
  const t = all.scenarios;
  const [state, setState] = useState<{
    pending?: FixtureScenario;
    error?: string;
  }>({});

  async function run(scenario: FixtureScenario) {
    setState({ pending: scenario });
    try {
      const { runId } = await api<{ runId: string }>(
        'POST',
        `/admin/platforms/${code}/sync`,
        { scenario },
      );
      router.push(link(`/admin/runs/${runId}`));
    } catch (e) {
      setState({ error: (e as Error).message });
    }
  }

  return (
    <section className="mt-6 max-w-xl rounded-2xl border border-line bg-surface p-6">
      <h2 className="text-lg font-semibold">{t.heading}</h2>
      <p className="mt-1 text-sm text-muted">{t.intro}</p>
      {live ? (
        <p className="mt-3 text-sm">{t.liveNote}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {SCENARIOS.map((scenario) => (
            <li
              key={scenario}
              className="flex items-start justify-between gap-4 text-sm"
            >
              <span>
                <span className="font-semibold">{t.items[scenario].label}</span>
                <span className="block text-muted">
                  {t.items[scenario].effect}
                </span>
              </span>
              <button
                type="button"
                disabled={state.pending !== undefined}
                onClick={() => run(scenario)}
                className="shrink-0 h-9 rounded-lg border border-line-2 px-3 text-sm font-semibold transition-colors hover:border-foreground disabled:opacity-50"
              >
                {state.pending === scenario ? all.starting : t.run}
              </button>
            </li>
          ))}
        </ul>
      )}
      {state.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {state.error}
        </p>
      )}
    </section>
  );
}
