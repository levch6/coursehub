'use client';

import type { PricePoint } from '@coursehub/contracts';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useMessages } from '@/i18n/client';
import { formatter } from '@/lib/format';

interface Step {
  time: number;
  price: number;
  point: PricePoint;
}

const readInk = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() ||
  '250 250 250';

/**
 * Price history as an ASCII step chart: the price holds (─) until the platform changes it
 * (│ with rounded corners), each change a dot, the area under the line in faint dots. The
 * line draws itself in from the left; hover snaps to the nearest change and names it. The
 * canvas carries a summary for screen readers, and the same data is a table below.
 */
export function PriceChart({
  points,
  until,
  compact = false,
}: {
  points: PricePoint[];
  /** The last price is known to hold until this moment (the last sync that saw the course). */
  until?: string;
  compact?: boolean;
}) {
  const f = formatter(useLocale());
  const t = useMessages().chart;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(
    null,
  );
  const steps: Step[] = points
    .filter((p) => p.priceUah !== null)
    .map((p) => ({
      time: Date.parse(p.capturedAt),
      price: p.priceUah!,
      point: p,
    }));
  const key = steps.map((s) => `${s.time}:${s.price}`).join('|');

  useEffect(() => {
    const cv = canvas.current;
    const g = cv?.getContext('2d');
    const [firstStep] = steps;
    const lastStep = steps.at(-1);
    if (!cv || !g || !firstStep || !lastStep) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mono =
      getComputedStyle(document.body).getPropertyValue('--font-geist-mono') ||
      'monospace';
    const CELL = compact ? 11 : 12;
    const rows = compact ? 6 : 12;
    const t0 = firstStep.time;
    const t1 = Math.max(
      until ? Date.parse(until) : lastStep.time,
      lastStep.time,
      t0 + 86_400_000,
    );
    const prices = steps.map((s) => s.price);
    const lo = Math.min(...prices),
      hi = Math.max(...prices);
    const pad = (hi - lo || hi || 1) * 0.14;
    const vmin = Math.max(0, lo - pad),
      vmax = hi + pad;
    const levels = hi === lo ? [hi] : [hi, (hi + lo) / 2, lo];
    const labels = levels.map((v) => f.uah(v));
    let W = 0,
      dpr = 1,
      cw = 0,
      ch = 0,
      cols = 0,
      axis = 0,
      plot = 0;
    let ink = readInk(),
      reveal = still ? 1 : 0,
      hover = -1,
      frame = 0;

    const size = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = cv.clientWidth;
      g.font = `400 ${CELL}px ${mono}`;
      cw = g.measureText('M').width || CELL * 0.6;
      ch = Math.round(CELL * 1.45);
      cols = Math.floor(W / cw);
      axis = Math.max(...labels.map((l) => l.length)) + 2;
      plot = Math.max(8, cols - axis - 1);
      const H = (rows + 1.6) * ch;
      cv.style.height = `${H}px`;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      place();
    };
    const colOf = (time: number) =>
      axis + Math.round(((time - t0) / (t1 - t0)) * (plot - 1));
    // each change's column: on the time scale, but never closer than GAP characters to
    // the previous one, so changes days apart stay readable on a months-long axis
    const GAP = 3;
    let xs: number[] = [];
    const place = () => {
      // forwards: GAP after the previous change; backwards: GAP before the next one,
      // the last within the plot
      let after = -Infinity;
      let before = axis + plot - 2 + GAP;
      xs = steps
        .map((s) => (after = Math.max(colOf(s.time), after + GAP)))
        .reverse()
        .map((c) => (before = Math.min(c, before - GAP)))
        .reverse()
        .map((c) => Math.max(axis, c));
    };
    const rowOf = (v: number) =>
      Math.round((1 - (v - vmin) / (vmax - vmin || 1)) * (rows - 1));

    const draw = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, cv.height);
      g.font = `400 ${CELL}px ${mono}`;
      g.textBaseline = 'top';
      const put = (x: number, y: number, s: string, a: number) => {
        g.fillStyle = `rgb(${ink} / ${a})`;
        g.fillText(s, x * cw, y * ch);
      };
      levels.forEach((v, i) => {
        const y = rowOf(v);
        const label = labels[i] ?? '';
        put(axis - 2 - label.length, y, label, 0.55);
        for (let x = axis; x < axis + plot; x += 2) put(x, y, '·', 0.2);
      });
      const end = axis + plot - 1;
      const limit = axis + Math.floor(plot * reveal);
      const pts = steps.map((s, i) => ({
        x: xs[i] ?? axis,
        y: rowOf(s.price),
      }));
      pts.forEach((a, i) => {
        const b = pts[i + 1];
        const bx = b ? b.x : end;
        for (let x = a.x; x <= bx && x <= limit; x++) {
          for (let y = a.y + 1; y < rows; y++)
            if ((x + y) % 2 === 0) put(x, y, '.', 0.18);
          put(x, a.y, '─', 0.95);
        }
        if (b && b.x <= limit && b.y !== a.y) {
          const up = b.y < a.y;
          for (let y = Math.min(a.y, b.y) + 1; y < Math.max(a.y, b.y); y++)
            put(b.x, y, '│', 0.95);
          put(b.x, a.y, up ? '╯' : '╮', 0.95);
          put(b.x, b.y, up ? '╭' : '╰', 0.95);
        }
        if (a.x <= limit) put(a.x, a.y, '●', 1);
      });
      const from = f.shortDate(t0);
      const to = f.shortDate(t1);
      put(axis, rows + 0.45, from, 0.55);
      if (to !== from) put(end - to.length + 1, rows + 0.45, to, 0.55);
      const p = pts[hover];
      if (p) {
        for (let y = 0; y < rows; y++) if (y !== p.y) put(p.x, y, '┆', 0.4);
        put(p.x, p.y, '◉', 1);
      }
    };

    size();
    draw();
    if (!still) {
      const start = performance.now();
      const step = (now: number) => {
        reveal = Math.min(1, (now - start) / 900);
        draw();
        if (reveal < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }
    const onMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      const x = (e.clientX - r.left) / cw;
      let best = 0;
      let distance = Infinity;
      xs.forEach((c, i) => {
        if (Math.abs(c - x) < distance) [best, distance] = [i, Math.abs(c - x)];
      });
      const step = steps[best];
      const col = xs[best];
      if (!step || col === undefined) return;
      hover = best;
      draw();
      setTip({ i: best, x: col * cw, y: rowOf(step.price) * ch });
    };
    const onLeave = () => {
      hover = -1;
      draw();
      setTip(null);
    };
    const onTheme = () => {
      ink = readInk();
      draw();
    };
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerleave', onLeave);
    addEventListener('themechange', onTheme);
    scheme.addEventListener('change', onTheme);
    const ro = new ResizeObserver(() => {
      size();
      draw();
    });
    ro.observe(cv);
    return () => {
      cancelAnimationFrame(frame);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerleave', onLeave);
      removeEventListener('themechange', onTheme);
      scheme.removeEventListener('change', onTheme);
      ro.disconnect();
    };
    // redraw when the data changes, not on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, until, compact]);

  const [firstStep] = steps;
  const lastStep = steps.at(-1);
  if (!firstStep || !lastStep) {
    return <p className="text-sm text-muted">{t.noData}</p>;
  }

  const prices = steps.map((s) => s.price);
  const first = firstStep.price;
  const last = lastStep.price;
  const summary = t.summary(
    f.uah(Math.min(...prices)),
    f.uah(Math.max(...prices)),
    f.uah(last),
    last < first ? f.uah(first - last) : undefined,
  );
  const active = tip && steps[tip.i];

  return (
    <figure className="relative">
      <canvas
        ref={canvas}
        role="img"
        aria-label={summary}
        className="block w-full cursor-crosshair touch-none"
        style={{ height: ((compact ? 6 : 12) + 1.6) * 17 }}
      />
      {active && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+12px)] rounded-lg bg-foreground px-2.5 py-2 text-[0.8125rem] leading-snug whitespace-nowrap text-background tabular-nums shadow-[0_12px_30px_-12px_var(--shadow-deep)]"
          style={{ left: tip.x, top: tip.y }}
        >
          <div>{f.date(active.time)}</div>
          <div className="font-semibold">
            {f.uah(active.price)}
            {active.point.currency &&
              active.point.currency !== 'UAH' &&
              active.point.priceOriginal !== null &&
              ` · ${f.money(active.point.priceOriginal, active.point.currency)}`}
          </div>
          {active.point.simulated && <div>{t.simulated}</div>}
        </div>
      )}
      {!compact && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-muted underline underline-offset-4 hover:text-foreground">
            {t.table}
          </summary>
          <table className="mt-2 w-full text-left tabular-nums">
            <thead>
              <tr className="text-dim">
                <th className="py-1.5 font-normal">{t.date}</th>
                <th className="py-1.5 font-normal">{t.price}</th>
                <th className="py-1.5 font-normal">{t.original}</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((step) => (
                <tr key={step.time} className="border-t border-line">
                  <td className="py-1.5">{f.date(step.time)}</td>
                  <td className="py-1.5">
                    {f.uah(step.price)}
                    {step.point.simulated && (
                      <span className="text-dim">{t.simulatedShort}</span>
                    )}
                  </td>
                  <td className="py-1.5 text-muted">
                    {step.point.priceOriginal !== null && step.point.currency
                      ? f.money(step.point.priceOriginal, step.point.currency)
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
