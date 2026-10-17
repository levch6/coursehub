'use client';

import type { PricePoint } from '@coursehub/contracts';
import { useId, useState, type PointerEvent } from 'react';

const uah = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 });
const formatUah = (amount: number) => `${uah.format(Math.round(amount))} ₴`;
const shortDate = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'short',
});
const withTime = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const longDate = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const WIDTH = 600;
const PAD = { top: 12, right: 12, bottom: 24, left: 64 };

interface Step {
  time: number;
  price: number;
  point: PricePoint;
}

/**
 * Price history as a step line: a price holds until the platform changes it.
 * Single series, so no legend (the heading names it); hover snaps a crosshair to
 * the nearest change; the same data is available as a table.
 */
export function PriceChart({
  points,
  until,
  height = 180,
  compact = false,
}: {
  points: PricePoint[];
  /** The last price is known to hold until this moment (the last sync that saw the course). */
  until?: string;
  height?: number;
  compact?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  const steps: Step[] = points
    .filter((p) => p.priceUah !== null)
    .map((p) => ({
      time: Date.parse(p.capturedAt),
      price: p.priceUah!,
      point: p,
    }));

  if (steps.length === 0) {
    return <p className="text-sm text-muted">Даних про ціну ще немає.</p>;
  }

  const pad = compact ? { top: 8, right: 8, bottom: 8, left: 8 } : PAD;
  const start = steps[0].time;
  const lastChange = steps.at(-1)!.time;
  const end = Math.max(until ? Date.parse(until) : lastChange, lastChange);
  // a lone point (or several at one moment) still needs a visible width
  const span = Math.max(end - start, 60_000);
  const axisDate = span < 2 * 86_400_000 ? withTime : shortDate;
  const prices = steps.map((s) => s.price);
  let low = Math.min(...prices);
  let high = Math.max(...prices);
  if (low === high) {
    low = Math.max(0, low * 0.8);
    high = high * 1.2 || 1;
  }
  const x = (time: number) =>
    pad.left + ((time - start) / span) * (WIDTH - pad.left - pad.right);
  const y = (price: number) =>
    pad.top +
    (1 - (price - low) / (high - low)) * (height - pad.top - pad.bottom);

  // step-after: horizontal until the next change, then vertical
  let line = `M ${x(steps[0].time)} ${y(steps[0].price)}`;
  for (const step of steps.slice(1)) {
    line += ` H ${x(step.time)} V ${y(step.price)}`;
  }
  line += ` H ${x(start + span)}`;
  const baseline = height - pad.bottom;
  const area = `${line} V ${baseline} H ${x(steps[0].time)} Z`;
  const ticks = [high, (high + low) / 2, low];

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const pointerX = ((event.clientX - box.left) / box.width) * WIDTH;
    let nearest = 0;
    steps.forEach((step, i) => {
      if (
        Math.abs(x(step.time) - pointerX) <
        Math.abs(x(steps[nearest].time) - pointerX)
      ) {
        nearest = i;
      }
    });
    setHover(nearest);
  };

  const active = hover !== null ? steps[hover] : null;
  const first = steps[0].price;
  const last = steps.at(-1)!.price;
  const summary = `Ціна від ${formatUah(Math.min(...prices))} до ${formatUah(Math.max(...prices))}; зараз ${formatUah(last)}${last < first ? `, на ${formatUah(first - last)} дешевше, ніж спочатку` : ''}.`;

  return (
    <figure className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        className="h-auto w-full touch-none"
        role="img"
        aria-labelledby={titleId}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <title id={titleId}>{summary}</title>
        {!compact &&
          ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={WIDTH - pad.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--chart-grid)"
                strokeWidth={1}
              />
              <text
                x={pad.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted text-[11px]"
              >
                {formatUah(tick)}
              </text>
            </g>
          ))}
        <path d={area} fill="var(--chart-series)" opacity={0.1} />
        <path
          d={line}
          fill="none"
          stroke="var(--chart-series)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {steps.map((step, i) => (
          <circle
            key={step.time}
            cx={x(step.time)}
            cy={y(step.price)}
            r={i === hover ? 5 : 4}
            fill="var(--chart-series)"
            stroke="var(--card)"
            strokeWidth={2}
          />
        ))}
        {active && (
          <line
            x1={x(active.time)}
            x2={x(active.time)}
            y1={pad.top}
            y2={baseline}
            stroke="var(--muted)"
            strokeWidth={1}
          />
        )}
        {!compact && (
          <>
            <text
              x={pad.left}
              y={height - 6}
              className="fill-muted text-[11px]"
            >
              {axisDate.format(start)}
            </text>
            <text
              x={WIDTH - pad.right}
              y={height - 6}
              textAnchor="end"
              className="fill-muted text-[11px]"
            >
              {axisDate.format(start + span)}
            </text>
          </>
        )}
      </svg>
      {active && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md"
          style={{ left: `${(x(active.time) / WIDTH) * 100}%` }}
        >
          <div className="text-muted">
            {(span < 2 * 86_400_000 ? withTime : longDate).format(active.time)}
          </div>
          <div className="font-semibold">{formatUah(active.price)}</div>
          {active.point.currency && active.point.currency !== 'UAH' && (
            <div className="text-muted">
              {active.point.priceOriginal} {active.point.currency}
            </div>
          )}
        </div>
      )}
      {!compact && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-muted">Таблиця цін</summary>
          <table className="mt-2 w-full text-left">
            <thead>
              <tr className="text-muted">
                <th className="py-1 font-normal">Дата</th>
                <th className="py-1 font-normal">Ціна</th>
                <th className="py-1 font-normal">В оригіналі</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((step) => (
                <tr key={step.time} className="border-t border-border">
                  <td className="py-1">{longDate.format(step.time)}</td>
                  <td className="py-1">{formatUah(step.price)}</td>
                  <td className="py-1 text-muted">
                    {step.point.priceOriginal !== null
                      ? `${step.point.priceOriginal} ${step.point.currency}`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </figure>
  );
}
