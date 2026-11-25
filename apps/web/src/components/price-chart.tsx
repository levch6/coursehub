'use client';

import type { PricePoint } from '@coursehub/contracts';
import { useId, useState, type PointerEvent } from 'react';
import {
  formatDate,
  formatMoney,
  formatShortDate,
  formatShortDateTime,
  formatUah,
} from '@/lib/format';

const WIDTH = 600;
const PAD = { top: 12, right: 12, bottom: 24, left: 64 };

interface Step {
  time: number;
  price: number;
  point: PricePoint;
}

/**
 * Price history as a step line: a price holds until the platform changes it.
 * Drawn like an engraving: the line in the platform's ink, the area under it hatched
 * with fine lines instead of a flat fill. Single series, so no legend (the heading
 * names it); hover snaps a crosshair to the nearest change; the same data is
 * available as a table.
 */
export function PriceChart({
  points,
  until,
  height = 180,
  compact = false,
  ink = 'var(--foreground)',
}: {
  points: PricePoint[];
  /** The last price is known to hold until this moment (the last sync that saw the course). */
  until?: string;
  height?: number;
  compact?: boolean;
  /** The platform's ink. */
  ink?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  const hatchId = `${useId()}-hatch`;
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

  // a compact chart sits in a narrow column: a smaller canvas keeps its labels readable
  const width = compact ? 320 : WIDTH;
  const pad = compact ? { top: 10, right: 60, bottom: 10, left: 60 } : PAD;
  const start = steps[0].time;
  const lastChange = steps.at(-1)!.time;
  const end = Math.max(until ? Date.parse(until) : lastChange, lastChange);
  // a lone point (or several at one moment) still needs a visible width
  const span = Math.max(end - start, 60_000);
  const axisDate =
    span < 2 * 86_400_000 ? formatShortDateTime : formatShortDate;
  const prices = steps.map((s) => s.price);
  let low = Math.min(...prices);
  let high = Math.max(...prices);
  if (low === high) {
    low = Math.max(0, low * 0.8);
    high = high * 1.2 || 1;
  } else {
    // breathing room: the lowest price should not sit on the frame
    const margin = (high - low) * 0.2;
    low = Math.max(0, low - margin);
    high += margin * 0.5;
  }
  const x = (time: number) =>
    pad.left + ((time - start) / span) * (width - pad.left - pad.right);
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
    const pointerX = ((event.clientX - box.left) / box.width) * width;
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
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full touch-none"
        role="img"
        aria-labelledby={titleId}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <title id={titleId}>{summary}</title>
        <defs>
          <pattern
            id={hatchId}
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="5" stroke={ink} strokeWidth="0.8" />
          </pattern>
        </defs>
        {!compact &&
          ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--chart-grid)"
                strokeWidth={1}
                strokeDasharray="2 4"
              />
              <text
                x={pad.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted text-[12px] tabular-nums"
              >
                {formatUah(tick)}
              </text>
            </g>
          ))}
        <path d={area} fill={`url(#${hatchId})`} opacity={0.35} />
        <path
          d={line}
          fill="none"
          stroke={ink}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {steps.map((step, i) => (
          <circle
            key={step.time}
            cx={x(step.time)}
            cy={y(step.price)}
            r={i === hover ? 5 : 3.5}
            fill="var(--card)"
            stroke={ink}
            strokeWidth={2}
          />
        ))}
        {compact && (
          <>
            <text
              x={pad.left - 8}
              y={y(steps[0].price)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted text-[13px] tabular-nums"
            >
              {formatUah(steps[0].price)}
            </text>
            <text
              x={width - pad.right + 8}
              y={y(steps.at(-1)!.price)}
              dominantBaseline="middle"
              className="text-[13px] font-bold tabular-nums"
              style={{ fill: ink }}
            >
              {formatUah(steps.at(-1)!.price)}
            </text>
          </>
        )}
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
              className="fill-muted text-[12px]"
            >
              {axisDate(start)}
            </text>
            <text
              x={width - pad.right}
              y={height - 6}
              textAnchor="end"
              className="fill-muted text-[12px]"
            >
              {axisDate(start + span)}
            </text>
          </>
        )}
      </svg>
      {active && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-[0_8px_20px_-8px_rgb(0_0_0/0.3)]"
          style={{ left: `${(x(active.time) / width) * 100}%` }}
        >
          <div className="text-muted">
            {(span < 2 * 86_400_000 ? formatShortDateTime : formatDate)(
              active.time,
            )}
          </div>
          <div className="font-bold tabular-nums">
            {formatUah(active.price)}
          </div>
          {active.point.simulated && (
            <div className="text-muted">імітація адміністратора</div>
          )}
          {active.point.currency &&
            active.point.currency !== 'UAH' &&
            active.point.priceOriginal !== null && (
              <div className="text-muted">
                {formatMoney(active.point.priceOriginal, active.point.currency)}
              </div>
            )}
        </div>
      )}
      {!compact && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-muted underline underline-offset-4 hover:text-foreground">
            Таблиця цін
          </summary>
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
                  <td className="py-1">{formatDate(step.time)}</td>
                  <td className="py-1">
                    {formatUah(step.price)}
                    {step.point.simulated && (
                      <span className="text-muted"> (імітація)</span>
                    )}
                  </td>
                  <td className="py-1 text-muted">
                    {step.point.priceOriginal !== null && step.point.currency
                      ? formatMoney(
                          step.point.priceOriginal,
                          step.point.currency,
                        )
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
