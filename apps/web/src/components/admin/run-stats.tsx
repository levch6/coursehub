import type { ScrapeRunStats } from '@coursehub/contracts';
import { INTL_LOCALE, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';

/** What the scraper measured during a run: requests, pace per host, errors, field coverage. */
export function RunStats({
  stats,
  locale,
}: {
  stats: ScrapeRunStats;
  locale: Locale;
}) {
  const t = messages[locale].admin.stats;
  const number = new Intl.NumberFormat(INTL_LOCALE[locale]);
  const oneDecimal = new Intl.NumberFormat(INTL_LOCALE[locale], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const percent = new Intl.NumberFormat(INTL_LOCALE[locale], {
    style: 'percent',
    maximumFractionDigits: 0,
  });
  const duration = (ms: number) => {
    const seconds = Math.round(ms / 1000);
    if (seconds < 60) return t.seconds(String(seconds));
    return t.minutes(String(Math.floor(seconds / 60)), String(seconds % 60));
  };
  const size = (bytes: number) =>
    bytes < 1024 * 1024
      ? t.kb(number.format(Math.round(bytes / 1024)))
      : t.mb(oneDecimal.format(bytes / 1024 / 1024));
  const statuses = Object.entries(stats.statuses)
    .map(
      ([status, count]) =>
        `${status === 'network' ? t.network : status}: ${number.format(count)}`,
    )
    .join(', ');
  const facts: Array<[string, string]> = [
    [
      t.data,
      stats.mode === 'live'
        ? stats.proxyDown === 'list-only'
          ? t.proxyListOnly
          : stats.proxyDown === 'stop'
            ? t.proxyStop
            : stats.viaProxy
              ? t.liveViaProxy
              : t.live
        : t.demo,
    ],
    [t.duration, duration(stats.durationMs)],
    [
      t.requests,
      t.requestsValue(
        number.format(stats.requests),
        number.format(stats.retries),
      ),
    ],
    [t.responses, statuses || '—'],
    [t.latency, t.ms(number.format(stats.avgLatencyMs))],
    [t.volume, size(stats.bytes)],
    ...(stats.reused
      ? ([[t.reused, t.reusedValue(number.format(stats.reused))]] as Array<
          [string, string]
        >)
      : []),
    ...(stats.skipped
      ? ([[t.skipped, t.skippedValue(number.format(stats.skipped))]] as Array<
          [string, string]
        >)
      : []),
  ];
  const hosts = Object.entries(stats.hosts);
  const coverage = Object.entries(stats.coverage);

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{t.heading}</h2>
      <dl className="grid gap-x-8 gap-y-2 rounded-2xl border border-line bg-surface p-6 text-sm sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>

      {hosts.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-sm">
            <caption className="p-3 text-left font-semibold">{t.hosts}</caption>
            <thead className="text-left text-muted">
              <tr className="border-y border-line">
                <th className="p-3 font-normal">{t.host}</th>
                <th className="p-3 text-right font-normal">{t.hostRequests}</th>
                <th className="p-3 text-right font-normal">{t.lastDelay}</th>
              </tr>
            </thead>
            <tbody>
              {hosts.map(([host, h]) => (
                <tr key={host} className="border-b border-line last:border-0">
                  <td className="p-3 font-mono text-xs">{host}</td>
                  <td className="p-3 text-right">
                    {number.format(h.requests)}
                  </td>
                  <td className="p-3 text-right">
                    {t.seconds(oneDecimal.format(h.delayMs / 1000))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {stats.topErrors.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface p-6 text-sm">
          <h3 className="mb-2 font-semibold">{t.topErrors}</h3>
          <ul className="space-y-1">
            {stats.topErrors.map((e) => (
              <li key={e.message} className="flex justify-between gap-4">
                <span className="break-all">{e.message}</span>
                <span className="shrink-0 text-muted">
                  × {number.format(e.count)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {coverage.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface p-6 text-sm">
          <h3 className="mb-1 font-semibold">{t.coverage}</h3>
          <p className="mb-3 text-muted">{t.coverageHint}</p>
          <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {coverage.map(([field, share]) => (
              <div key={field} className="flex justify-between gap-4">
                <dt className="text-muted">{t.fields[field] ?? field}</dt>
                <dd>{percent.format(share)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
