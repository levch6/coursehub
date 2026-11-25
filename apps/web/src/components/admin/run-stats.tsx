import type { ScrapeRunStats } from '@coursehub/contracts';

const FIELD_LABELS: Record<string, string> = {
  description: 'Опис',
  syllabus: 'Програма',
  language: 'Мова',
  level: 'Рівень',
  durationText: 'Тривалість',
  rating: 'Рейтинг',
  ratingsCount: 'Кількість оцінок',
  instructors: 'Викладачі',
  institution: 'Заклад',
  imageUrl: 'Зображення',
  categories: 'Категорії',
  hasCertificate: 'Сертифікат',
  isFree: 'Безкоштовність',
  price: 'Ціна',
  listPrice: 'Ціна до знижки',
  startDate: 'Дата старту',
};

const number = new Intl.NumberFormat('uk-UA');
const percent = new Intl.NumberFormat('uk-UA', {
  style: 'percent',
  maximumFractionDigits: 0,
});

function duration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} с`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} хв ${seconds % 60} с`;
}

function size(bytes: number): string {
  if (bytes < 1024 * 1024)
    return `${number.format(Math.round(bytes / 1024))} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
}

/** What the scraper measured during a run: requests, pace per host, errors, field coverage. */
export function RunStats({ stats }: { stats: ScrapeRunStats }) {
  const statuses = Object.entries(stats.statuses)
    .map(
      ([status, count]) =>
        `${status === 'network' ? 'мережа' : status}: ${number.format(count)}`,
    )
    .join(', ');
  const facts: Array<[string, string]> = [
    [
      'Дані',
      stats.mode === 'live'
        ? stats.proxyDown === 'list-only'
          ? 'проксі не відповів: список перевірено напряму, ціни й деталі з попереднього запуску'
          : stats.proxyDown === 'stop'
            ? 'проксі не відповів, а напряму платформа нас не пускає'
            : `живі, з платформи${stats.viaProxy ? ', через проксі' : ''}`
        : 'збережені демо-дані',
    ],
    ['Тривалість', duration(stats.durationMs)],
    [
      'Запитів',
      `${number.format(stats.requests)} (повторів: ${number.format(stats.retries)})`,
    ],
    ['Відповіді', statuses || '—'],
    ['Середній час відповіді', `${number.format(stats.avgLatencyMs)} мс`],
    ['Обсяг', size(stats.bytes)],
    ...(stats.reused
      ? ([
          [
            'Без перечитування',
            `${number.format(stats.reused)} (дані з попередніх запусків)`,
          ],
        ] as Array<[string, string]>)
      : []),
  ];
  const hosts = Object.entries(stats.hosts);
  const coverage = Object.entries(stats.coverage);

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">Статистика скрапера</h2>
      <dl className="grid gap-x-8 gap-y-2 note-frame bg-card p-6 text-sm sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>

      {hosts.length > 0 && (
        <div className="overflow-x-auto note-frame bg-card">
          <table className="w-full text-sm">
            <caption className="p-3 text-left font-bold">Сайти</caption>
            <thead className="text-left text-muted">
              <tr className="border-y border-border">
                <th className="p-3 font-normal">Хост</th>
                <th className="p-3 text-right font-normal">Запитів</th>
                <th className="p-3 text-right font-normal">Пауза наприкінці</th>
              </tr>
            </thead>
            <tbody>
              {hosts.map(([host, h]) => (
                <tr key={host} className="border-b border-border last:border-0">
                  <td className="p-3 font-mono text-xs">{host}</td>
                  <td className="p-3 text-right">
                    {number.format(h.requests)}
                  </td>
                  <td className="p-3 text-right">
                    {(h.delayMs / 1000).toFixed(1).replace('.', ',')} с
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {stats.topErrors.length > 0 && (
        <div className="note-frame bg-card p-6 text-sm">
          <h3 className="mb-2 font-bold">Найчастіші помилки</h3>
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
        <div className="note-frame bg-card p-6 text-sm">
          <h3 className="mb-1 font-bold">Заповненість полів</h3>
          <p className="mb-3 text-muted">
            Частка отриманих курсів, у яких платформа віддала поле. Різке
            падіння означає, що змінився формат даних.
          </p>
          <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {coverage.map(([field, share]) => (
              <div key={field} className="flex justify-between gap-4">
                <dt className="text-muted">{FIELD_LABELS[field] ?? field}</dt>
                <dd>{percent.format(share)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
