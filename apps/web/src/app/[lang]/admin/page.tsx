import type { AdminDashboard, AdminPlatform } from '@coursehub/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { RunNowButton } from '@/components/admin/run-now-button';
import { RunStatus } from '@/components/admin/run-status';
import { adminPath } from '@/i18n/locales';
import { requireAdmin } from '@/lib/admin';
import { formatCount, formatShortDateTime } from '@/lib/format';
import { getAsViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Адмінка' };

const when = (iso: string | null) => (iso ? formatShortDateTime(iso) : '—');

export default function AdminPage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-[4px] bg-card" />}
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
    <div className="note-frame bg-card p-4">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1 text-[1.75rem] leading-tight font-bold tabular-nums">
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

  return (
    <div className="space-y-8">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Tile
          label="Курсів у каталозі"
          value={formatCount(dashboard.courses.active)}
          hint={`застарілих: ${dashboard.courses.stale}`}
        />
        <Tile
          label="Активні джерела"
          value={`${dashboard.platforms.active} з ${dashboard.platforms.total}`}
        />
        <Tile
          label="Помилок за 24 год"
          value={dashboard.errors24h}
          hint="на рівні окремих курсів"
        />
        <Tile
          label="Останній успішний синк"
          value={
            <span className="text-lg">
              {when(dashboard.lastSuccessfulSyncAt)}
            </span>
          }
        />
        <Tile
          label="Вузол скрапера"
          value={
            <span
              className={`inline-flex items-center gap-2 text-lg ${scraper.online ? 'text-success' : 'text-danger'}`}
            >
              <span
                aria-hidden
                className={`size-2.5 rounded-full ${scraper.online ? 'bg-current' : 'border-2 border-current'}`}
              />
              {scraper.online ? 'Онлайн' : 'Офлайн'}
            </span>
          }
          hint={
            scraper.online
              ? `режим ${scraper.mode}, сигнал ${when(scraper.lastSeenAt)}`
              : 'немає сигналу понад хвилину'
          }
        />
      </section>

      <section>
        <h2 className="mb-3 text-xl font-bold">Джерела даних</h2>
        <div className="note-frame overflow-x-auto bg-card">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-background/60 text-left text-muted">
              <tr className="border-b border-border">
                <th className="p-3 font-normal">Джерело</th>
                <th className="p-3 font-normal">Тип</th>
                <th className="p-3 font-normal">Розклад</th>
                <th className="p-3 font-normal">Курсів</th>
                <th className="p-3 font-normal">Останній запуск</th>
                <th className="p-3 font-normal" />
              </tr>
            </thead>
            <tbody>
              {platforms.map((p) => (
                <tr
                  key={p.id}
                  className="border-b border-border last:border-0 align-top"
                >
                  <td className="p-3">
                    <div className="font-bold">{p.name}</div>
                    <div className="text-sm text-muted">
                      {p.isActive ? p.baseUrl : 'вимкнене'}
                    </div>
                  </td>
                  <td className="p-3">
                    {p.parseType === 'api' ? 'API' : 'Скрапінг'}
                  </td>
                  <td className="p-3">
                    <code className="rounded bg-background px-1.5 py-0.5 text-sm">
                      {p.cronExpr ?? 'вручну'}
                    </code>
                    {p.nextRunAt && (
                      <div className="text-sm text-muted">
                        далі {when(p.nextRunAt)}
                      </div>
                    )}
                  </td>
                  <td className="p-3">
                    {p.courses}
                    <div className="text-sm text-muted">
                      ліміт {p.maxCourses}
                    </div>
                  </td>
                  <td className="p-3">
                    {p.lastRun ? (
                      <Link
                        href={adminPath(`/admin/runs/${p.lastRun.id}`)}
                        className="flex flex-col items-start gap-1 hover:underline"
                      >
                        <RunStatus status={p.lastRun.status} />
                        <span className="text-sm text-muted">
                          {when(p.lastRun.createdAt)}
                        </span>
                      </Link>
                    ) : (
                      <span className="text-muted">ще не було</span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex items-start gap-3">
                      <RunNowButton code={p.code} disabled={!p.isActive} />
                      <Link
                        href={adminPath(`/admin/platforms/${p.id}`)}
                        className="flex h-9 items-center text-sm font-bold text-accent underline underline-offset-4"
                      >
                        Змінити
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
        <h2 className="mb-3 text-xl font-bold">Останні запуски</h2>
        <div className="note-frame overflow-x-auto bg-card">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-background/60 text-left text-muted">
              <tr className="border-b border-border">
                <th className="p-3 font-normal">Коли</th>
                <th className="p-3 font-normal">Джерело</th>
                <th className="p-3 font-normal">Запуск</th>
                <th className="p-3 font-normal">Статус</th>
                <th className="p-3 font-normal">
                  Знайдено / нових / змінених / помилок
                </th>
                <th className="p-3 font-normal">Повідомлення</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.recentRuns.map((run) => (
                <tr
                  key={run.id}
                  className="border-b border-border last:border-0 align-top"
                >
                  <td className="p-3 whitespace-nowrap">
                    <Link
                      href={adminPath(`/admin/runs/${run.id}`)}
                      className="hover:underline"
                    >
                      {when(run.createdAt)}
                    </Link>
                  </td>
                  <td className="p-3">{run.platform.name}</td>
                  <td className="p-3 text-muted">
                    {run.trigger === 'cron' ? 'розклад' : 'вручну'}
                  </td>
                  <td className="p-3">
                    <RunStatus status={run.status} />
                  </td>
                  <td className="p-3 tabular-nums">
                    {run.found} / {run.created} / {run.updated} /{' '}
                    {run.errorsCount}
                  </td>
                  <td className="p-3 text-sm text-muted">{run.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
