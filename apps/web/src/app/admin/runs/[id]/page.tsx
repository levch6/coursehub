import type { ScrapeErrorEntry, ScrapeRunSummary } from '@coursehub/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { RunStatus } from '@/components/admin/run-status';
import { requireAdmin } from '@/lib/admin';
import { getAsViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Запуск синхронізації' };

const dateTime = new Intl.DateTimeFormat('uk-UA', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'Europe/Kyiv',
});

export default function RunPage({ params }: PageProps<'/admin/runs/[id]'>) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-card" />}
    >
      <Run params={params} />
    </Suspense>
  );
}

async function Run({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/runs/${id}`);
  const data = /^[0-9a-f-]{36}$/.test(id)
    ? await getAsViewer<{ run: ScrapeRunSummary; errors: ScrapeErrorEntry[] }>(
        `/admin/runs/${id}`,
      )
    : null;
  if (!data) notFound();
  const { run, errors } = data;
  const facts: Array<[string, string]> = [
    ['Джерело', run.platform.name],
    ['Запуск', run.trigger === 'cron' ? 'за розкладом' : 'вручну'],
    ['Поставлено в чергу', dateTime.format(new Date(run.createdAt))],
    [
      'Завершено',
      run.finishedAt ? dateTime.format(new Date(run.finishedAt)) : '—',
    ],
    ['Знайдено', String(run.found)],
    ['Нових / змінених', `${run.created} / ${run.updated}`],
    ['Помилок', String(run.errorsCount)],
  ];
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold">Запуск {run.platform.name}</h1>
          <RunStatus status={run.status} />
        </div>
        {run.message && <p className="mt-2 text-sm">{run.message}</p>}
        <dl className="mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <section>
        <h2 className="mb-3 text-lg font-semibold">
          Помилки ({errors.length})
        </h2>
        {errors.length === 0 ? (
          <p className="text-sm text-muted">Помилок немає.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-muted">
                <tr className="border-b border-border">
                  <th className="p-3 font-normal">Курс</th>
                  <th className="p-3 font-normal">Помилка</th>
                </tr>
              </thead>
              <tbody>
                {errors.map((e) => (
                  <tr
                    key={e.id}
                    className="border-b border-border last:border-0"
                  >
                    <td className="p-3 font-mono text-xs">
                      {e.externalId ?? e.url ?? '—'}
                    </td>
                    <td className="p-3">{e.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
