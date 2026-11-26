'use client';

import type { FixtureScenario } from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { adminPath } from '@/i18n/locales';
import { api } from '@/lib/client-api';

const SCENARIOS: Array<{
  scenario: FixtureScenario;
  label: string;
  effect: string;
}> = [
  {
    scenario: 'price-drop',
    label: 'Зниження ціни',
    effect:
      'кожен третій курс з ціною дешевшає на 30 %: хто стежить за ним, отримує лист',
  },
  {
    scenario: 'errors',
    label: 'Збої сторінок',
    effect:
      '40 % курсів не завантажуються: спрацьовує stop-loss, каталог не змінюється',
  },
  {
    scenario: 'empty',
    label: 'Порожній список',
    effect:
      'джерело не повертає жодного курсу: запуск відхилено, каталог не змінюється',
  },
  {
    scenario: 'shrink',
    label: 'Різке скорочення',
    effect: 'список у 20 разів менший: запуск відхилено як зламаний',
  },
];

/**
 * Demo scenarios for the defense: the source's demo data replayed as if the
 * platform misbehaved. The scraper node refuses them for sources read live.
 */
export function ScenarioPanel({ code, live }: { code: string; live: boolean }) {
  const router = useRouter();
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
      router.push(adminPath(`/admin/runs/${runId}`));
    } catch (e) {
      setState({ error: (e as Error).message });
    }
  }

  return (
    <section className="mt-6 max-w-xl note-frame bg-card p-6">
      <h2 className="text-lg font-bold">Контрольні сценарії</h2>
      <p className="mt-1 text-sm text-muted">
        Запуск на демо-даних джерела, ніби платформа поводиться інакше. Він
        змінює каталог як звичайний запуск, тож після показу запустіть джерело
        без сценарію.
      </p>
      {live ? (
        <p className="mt-3 text-sm">
          Це джерело читає живий сайт: сценарії доступні лише для джерел на
          демо-даних. Зниження ціни на живих даних показує кнопка «Імітувати
          зниження ціни» на сторінці платного курсу (її бачить лише адмін).
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {SCENARIOS.map(({ scenario, label, effect }) => (
            <li
              key={scenario}
              className="flex items-start justify-between gap-4 text-sm"
            >
              <span>
                <span className="font-bold">{label}</span>
                <span className="block text-muted">{effect}</span>
              </span>
              <button
                type="button"
                disabled={state.pending !== undefined}
                onClick={() => run(scenario)}
                className="shrink-0 h-9 rounded-lg border border-border-strong px-3 text-sm font-bold transition-colors hover:border-foreground disabled:opacity-50"
              >
                {state.pending === scenario ? 'Запуск…' : 'Запустити'}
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
