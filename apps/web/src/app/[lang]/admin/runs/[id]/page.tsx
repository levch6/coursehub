import type { ScrapeRunDetail } from '@coursehub/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { RunConsole } from '@/components/admin/run-console';
import { RunStats } from '@/components/admin/run-stats';
import { RunStatus } from '@/components/admin/run-status';
import { platformName } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { runMessageInEnglish } from '@/i18n/run-messages';
import { getLocale } from '@/i18n/server';
import { requireAdmin } from '@/lib/admin';
import { formatter } from '@/lib/format';
import { getAsViewer } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].admin.run.title };
}

export default function RunPage({
  params,
}: PageProps<'/[lang]/admin/runs/[id]'>) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-[4px] bg-surface" />}
    >
      <Run params={params} />
    </Suspense>
  );
}

async function Run({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/runs/${id}`);
  const data = /^[0-9a-f-]{36}$/.test(id)
    ? await getAsViewer<ScrapeRunDetail>(`/admin/runs/${id}`)
    : null;
  if (!data) notFound();
  const { run, errors } = data;
  const locale = await getLocale();
  const t = messages[locale].admin.run;
  const f = formatter(locale);
  const message = (text: string) =>
    locale === 'en' ? runMessageInEnglish(text) : text;
  const facts: Array<[string, string]> = [
    [t.source, platformName(run.platform, locale)],
    [
      t.trigger,
      run.trigger === 'cron'
        ? t.byCron
        : run.sampleSize !== null
          ? t.demoRun(f.courses(run.sampleSize))
          : t.byHand,
    ],
    [t.queued, f.dateTime(run.createdAt)],
    [t.finished, run.finishedAt ? f.dateTime(run.finishedAt) : '—'],
    [t.found, f.amount(run.found)],
    [t.createdUpdated, `${f.amount(run.created)} / ${f.amount(run.updated)}`],
    [t.errors, f.amount(run.errorsCount)],
  ];
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-semibold">
            {t.heading(platformName(run.platform, locale))}
          </h2>
          <RunStatus status={run.status} locale={locale} />
        </div>
        {run.message && (
          <p className="mt-2 text-sm whitespace-pre-line">
            {message(run.message)}
          </p>
        )}
        <dl className="mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <RunConsole
        key={run.id}
        runId={run.id}
        open={run.status === 'queued' || run.status === 'running'}
      />
      {run.stats && <RunStats stats={run.stats} locale={locale} />}
      <section>
        <h2 className="mb-3 text-lg font-semibold">
          {t.errorsHeading(errors.length)}
        </h2>
        {errors.length === 0 ? (
          <p className="text-sm text-muted">{t.noErrors}</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-muted">
                <tr className="border-b border-line">
                  <th className="p-3 font-normal">{t.course}</th>
                  <th className="p-3 font-normal">{t.error}</th>
                </tr>
              </thead>
              <tbody>
                {errors.map((e) => (
                  <tr key={e.id} className="border-b border-line last:border-0">
                    <td className="p-3 font-mono text-xs">
                      {e.externalId ?? e.url ?? '—'}
                    </td>
                    <td className="p-3">{message(e.message)}</td>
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
