import type { AdminDashboard, AdminPlatform } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from '@/components/link';
import { Suspense, type ReactNode } from 'react';
import { RunNowButton } from '@/components/admin/run-now-button';
import { RunStatus } from '@/components/admin/run-status';
import { localePath, platformName } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { runMessageInEnglish } from '@/i18n/run-messages';
import { getLocale } from '@/i18n/server';
import { requireAdmin } from '@/lib/admin';
import { formatter } from '@/lib/format';
import { getAsViewer } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].admin.title };
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-[4px] bg-surface" />}
    >
      <Dashboard />
    </Suspense>
  );
}

function Tile({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1 text-[1.75rem] leading-tight font-semibold tabular-nums">
        {value}
      </div>
      {hint && <div className="mt-1 text-sm text-muted">{hint}</div>}
    </div>
  );
}

async function Dashboard() {
  await requireAdmin('/admin');
  const [dashboard, platforms] = await Promise.all([
    getAsViewer<AdminDashboard>('/admin/dashboard'),
    getAsViewer<AdminPlatform[]>('/admin/platforms'),
  ]);
  if (!dashboard || !platforms) return null;
  const { scraper } = dashboard;
  const locale = await getLocale();
  const all = messages[locale].admin;
  const t = all.dashboard;
  const f = formatter(locale);
  const when = (iso: string | null) => (iso ? f.shortDateTime(iso) : '—');
  const link = (path: string) => localePath(locale, path);
  const message = (text: string | null) =>
    text && locale === 'en' ? runMessageInEnglish(text) : text;

  return (
    <div className="space-y-8">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Tile
          label={t.coursesInCatalog}
          value={f.count(dashboard.courses.active)}
          hint={t.stale(f.count(dashboard.courses.stale))}
        />
        <Tile
          label={t.activeSources}
          value={t.ofTotal(
            dashboard.platforms.active,
            dashboard.platforms.total,
          )}
        />
        <Tile
          label={t.errors24h}
          value={dashboard.errors24h}
          hint={t.errorsHint}
        />
        <Tile
          label={t.lastSync}
          value={
            <span className="text-lg">
              {when(dashboard.lastSuccessfulSyncAt)}
            </span>
          }
        />
        <Tile
          label={t.scraperNode}
          value={
            <span
              className={`inline-flex items-center gap-2 text-lg ${scraper.online ? 'text-foreground' : 'text-danger'}`}
            >
              <span
                aria-hidden
                className={`size-2.5 rounded-full ${scraper.online ? 'bg-current' : 'border-2 border-current'}`}
              />
              {scraper.online ? t.online : t.offline}
            </span>
          }
          hint={
            scraper.online
              ? t.onlineHint(scraper.mode ?? '—', when(scraper.lastSeenAt))
              : t.offlineHint
          }
        />
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">{t.sources}</h2>
        <div className="rounded-2xl border border-line overflow-x-auto bg-surface">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-background/60 text-left text-muted">
              <tr className="border-b border-line">
                <th className="p-3 font-normal">{t.source}</th>
                <th className="p-3 font-normal">{t.type}</th>
                <th className="p-3 font-normal">{t.schedule}</th>
                <th className="p-3 font-normal">{t.courses}</th>
                <th className="p-3 font-normal">{t.lastRun}</th>
                <th className="p-3 font-normal" />
              </tr>
            </thead>
            <tbody>
              {platforms.map((p) => (
                <tr
                  key={p.id}
                  className="border-b border-line last:border-0 align-top"
                >
                  <td className="p-3">
                    <div className="font-semibold">
                      {platformName(p, locale)}
                    </div>
                    <div className="text-sm text-muted">
                      {p.isActive ? p.baseUrl : t.switchedOff}
                    </div>
                  </td>
                  <td className="p-3">{all.parseTypes[p.parseType]}</td>
                  <td className="p-3">
                    <code className="rounded bg-background px-1.5 py-0.5 text-sm">
                      {p.cronExpr ?? t.manualOnly}
                    </code>
                    {p.nextRunAt && (
                      <div className="text-sm text-muted">
                        {t.next(when(p.nextRunAt))}
                      </div>
                    )}
                  </td>
                  <td className="p-3">
                    {f.amount(p.courses)}
                    <div className="text-sm text-muted">
                      {t.limit(f.amount(p.maxCourses))}
                    </div>
                  </td>
                  <td className="p-3">
                    {p.lastRun ? (
                      <Link
                        href={link(`/admin/runs/${p.lastRun.id}`)}
                        className="flex flex-col items-start gap-1 hover:underline"
                      >
                        <RunStatus status={p.lastRun.status} locale={locale} />
                        <span className="text-sm text-muted">
                          {when(p.lastRun.createdAt)}
                        </span>
                      </Link>
                    ) : (
                      <span className="text-muted">{t.neverRun}</span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex items-start gap-3">
                      <RunNowButton code={p.code} disabled={!p.isActive} />
                      <Link
                        href={link(`/admin/platforms/${p.id}`)}
                        className="flex h-9 items-center text-sm font-semibold text-foreground underline underline-offset-4"
                      >
                        {t.edit}
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">{t.recentRuns}</h2>
        <div className="rounded-2xl border border-line overflow-x-auto bg-surface">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-background/60 text-left text-muted">
              <tr className="border-b border-line">
                <th className="p-3 font-normal">{t.when}</th>
                <th className="p-3 font-normal">{t.source}</th>
                <th className="p-3 font-normal">{t.run}</th>
                <th className="p-3 font-normal">{t.status}</th>
                <th className="p-3 font-normal">{t.counts}</th>
                <th className="p-3 font-normal">{t.message}</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.recentRuns.map((run) => (
                <tr
                  key={run.id}
                  className="border-b border-line last:border-0 align-top"
                >
                  <td className="p-3 whitespace-nowrap">
                    <Link
                      href={link(`/admin/runs/${run.id}`)}
                      className="hover:underline"
                    >
                      {when(run.createdAt)}
                    </Link>
                  </td>
                  <td className="p-3">{platformName(run.platform, locale)}</td>
                  <td className="p-3 text-muted">
                    {run.trigger === 'cron'
                      ? t.byCron
                      : run.sampleSize !== null
                        ? t.demoRun
                        : t.byHand}
                  </td>
                  <td className="p-3">
                    <RunStatus status={run.status} locale={locale} />
                  </td>
                  <td className="p-3 tabular-nums">
                    {run.found} / {run.created} / {run.updated} /{' '}
                    {run.errorsCount}
                  </td>
                  <td className="p-3 text-sm whitespace-pre-line text-muted">
                    {message(run.message)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
