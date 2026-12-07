'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** Density ramp, light to dark: the characters a shape is drawn with. */
const RAMP = ' .:-=+*%#@';

const reducedMotion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The ink of the current theme, as "r g b" (from --ink). */
const readInk = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() ||
  '250 250 250';

/** The family behind a next/font CSS variable, for the canvas. */
const family = (variable: string, fallback: string) =>
  getComputedStyle(document.body).getPropertyValue(variable).trim() || fallback;

/**
 * Text drawn back in characters at a large size: each cell of a character grid takes the
 * glyph whose density matches the letterform under it. A slow scan moves through the
 * letters and the pointer wipes them; a new text resolves cell by cell out of noise.
 * Purely decorative (aria-hidden): the real text is always on the page next to it.
 */
export function AsciiEcho({
  text,
  rows = 12,
  cell = 12,
  align = 'center',
  gain = 1,
  morph = true,
  className = '',
}: {
  text: string;
  rows?: number;
  /** Font size of one character, px. */
  cell?: number;
  align?: 'center' | 'left';
  /** Overall opacity of the drawing. */
  gain?: number;
  /** A new text resolves out of noise (else it simply replaces the old one). */
  morph?: boolean;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ set: (text: string, scramble: boolean) => void } | null>(
    null,
  );
  // the newest text: it can change before the fonts load and the drawing starts
  const latest = useRef(text);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const still = reducedMotion();
    const mono = family('--font-geist-mono', 'monospace');
    const sans = family('--font-geist', 'sans-serif');
    let W = 0,
      H = 0,
      cols = 0,
      cw = 0,
      ch = 0,
      dpr = 1;
    let target = new Float32Array(0);
    let settle = new Float32Array(0);
    let current = '';
    let ink = readInk();
    let pointer = { x: -1e3, y: -1e3 };
    let visible = true;
    let frame = 0;

    const layout = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = cv.clientWidth;
      g.font = `500 ${cell}px ${mono}`;
      cw = g.measureText('M').width || cell * 0.6;
      ch = Math.round(cell * 1.3);
      cols = Math.max(10, Math.floor(W / cw));
      H = rows * ch;
      cv.style.height = `${H}px`;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    };

    // the letterforms, sampled per character cell (3x3 samples each)
    const rasterize = (str: string) => {
      const S = 3,
        w = cols * S,
        h = rows * S,
        aspect = ch / cw,
        HH = h * aspect;
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const x = off.getContext('2d', { willReadFrequently: true });
      const out = new Float32Array(cols * rows);
      if (!x || !str) return out;
      x.fillStyle = '#fff';
      x.scale(1, 1 / aspect);
      x.font = `700 100px ${sans}`;
      const m = x.measureText('Hpjy');
      const asc = m.actualBoundingBoxAscent,
        desc = m.actualBoundingBoxDescent;
      let k = (HH * 0.92) / (asc + desc);
      const tw = x.measureText(str).width * k;
      if (tw > w * 0.96) k *= (w * 0.96) / tw;
      x.font = `700 ${100 * k}px ${sans}`;
      const left = align === 'center' ? (w - x.measureText(str).width) / 2 : 0;
      x.fillText(str, left, (HH - (asc + desc) * k) / 2 + asc * k);
      const px = x.getImageData(0, 0, w, h).data;
      for (let yy = 0; yy < rows; yy++)
        for (let xx = 0; xx < cols; xx++) {
          let s = 0;
          for (let j = 0; j < S; j++)
            for (let i = 0; i < S; i++)
              s += px[((yy * S + j) * w + (xx * S + i)) * 4] ?? 0;
          out[yy * cols + xx] = s / (S * S * 255);
        }
      return out;
    };

    const set = (str: string, scramble: boolean) => {
      current = str;
      const next = rasterize(str);
      const now = performance.now();
      if (!scramble || still || target.length !== next.length) {
        target = next;
        settle = new Float32Array(next.length);
      } else {
        next.forEach((value, i) => {
          if (Math.abs(value - (target[i] ?? 0)) > 0.02 || value > 0.04)
            settle[i] = now + (i % cols) * (900 / cols) + Math.random() * 280;
        });
        target = next;
      }
      if (still) draw(0);
    };

    const buckets = [0.28, 0.42, 0.58, 0.76, 1];
    const draw = (t: number) => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.font = `500 ${cell}px ${mono}`;
      g.textBaseline = 'top';
      const bins = buckets.map((limit) => ({
        limit,
        pos: [] as number[],
        glyphs: [] as string[],
      }));
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          let v = target[i] ?? 0;
          let c: string;
          if ((settle[i] ?? 0) > t) {
            if (v < 0.04 && Math.random() < 0.6) continue;
            c = RAMP.charAt(1 + Math.floor(Math.random() * (RAMP.length - 1)));
            v = 0.35;
          } else {
            if (v <= 0.04) continue;
            if (!still) {
              v += 0.14 * Math.sin(x * 0.09 - t * 0.0015 + y * 0.32);
              const dx = x - pointer.x,
                dy = (y - pointer.y) * (ch / cw);
              const d = Math.hypot(dx, dy);
              if (d < 9) v -= ((9 - d) / 9) * 0.95;
            }
            if (v <= 0.04) continue;
            c = RAMP.charAt(
              Math.min(
                RAMP.length - 1,
                Math.max(1, Math.round(v * (RAMP.length - 1))),
              ),
            );
          }
          const bin =
            bins.find(({ limit }) => Math.min(1, v) <= limit) ?? bins.at(-1);
          bin?.pos.push(x * cw, y * ch);
          bin?.glyphs.push(c);
        }
      for (const { limit, pos, glyphs } of bins) {
        if (!pos.length) continue;
        const a = Math.min(1, (0.22 + 0.78 * limit ** 1.4) * gain);
        g.fillStyle = `rgb(${ink} / ${a})`;
        glyphs.forEach((glyph, k) =>
          g.fillText(glyph, pos[2 * k] ?? 0, pos[2 * k + 1] ?? 0),
        );
      }
    };

    const loop = (t: number) => {
      if (visible) draw(t);
      frame = requestAnimationFrame(loop);
    };

    const host = cv.parentElement ?? cv;
    const onMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      pointer = { x: (e.clientX - r.left) / cw, y: (e.clientY - r.top) / ch };
    };
    const onLeave = () => (pointer = { x: -1e3, y: -1e3 });
    const onTheme = () => {
      ink = readInk();
      if (still) draw(0);
    };
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    addEventListener('themechange', onTheme);
    scheme.addEventListener('change', onTheme);
    // the newest entry is the canvas's current state
    const io = new IntersectionObserver(
      (entries) => (visible = entries.at(-1)?.isIntersecting ?? visible),
    );
    io.observe(cv);
    const ro = new ResizeObserver(() => {
      if (Math.abs(cv.clientWidth - W) < 1) return;
      layout();
      set(current, false);
    });

    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      layout();
      api.current = { set };
      set(latest.current, false);
      ro.observe(cv);
      if (!still) frame = requestAnimationFrame(loop);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      removeEventListener('themechange', onTheme);
      scheme.removeEventListener('change', onTheme);
      io.disconnect();
      ro.disconnect();
      api.current = null;
    };
    // the drawing is set up once; text changes go through `set` below
  }, [rows, cell, align, gain]);

  useEffect(() => {
    latest.current = text;
    // before the drawing starts, it picks up the newest text itself
    api.current?.set(text, morph);
  }, [text, morph]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      className={`block w-full ${className}`}
      style={{ height: rows * Math.round(cell * 1.3) }}
    />
  );
}

/**
 * Text inside `root` resolves out of ASCII noise left to right, like a terminal redraw.
 * The real text is in the DOM before and after; nothing happens under reduced motion.
 */
export function decode(root: Element, { delay = 0, duration = 380 } = {}) {
  if (reducedMotion()) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: [Text, string][] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.data.trim()) nodes.push([node, node.data]);
  }
  const start = performance.now() + delay;
  const tick = (t: number) => {
    const k = Math.max(0, Math.min(1, (t - start) / duration));
    for (const [node, text] of nodes) {
      const keep = Math.floor(text.length * k);
      let out = text.slice(0, keep);
      for (let i = keep; i < text.length; i++)
        out +=
          text[i] === ' '
            ? ' '
            : k === 0
              ? ' '
              : RAMP[1 + ((i * 7 + Math.floor(t / 45)) % (RAMP.length - 1))];
      node.data = out;
    }
    if (k < 1) requestAnimationFrame(tick);
    else for (const [node, text] of nodes) node.data = text;
  };
  requestAnimationFrame(tick);
}

/** Decodes the elements matching `selector` inside this block whenever `token` changes. */
export function Decode({
  token,
  selector,
  children,
  className,
}: {
  token: string;
  selector: string;
  children: ReactNode;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    // the first render stays as rendered: content is visible by default
    if (seen.current === null) {
      seen.current = token;
      return;
    }
    if (seen.current === token || !root.current) return;
    seen.current = token;
    root.current
      .querySelectorAll(selector)
      .forEach((el, i) => decode(el, { delay: i * 22, duration: 300 }));
  }, [token, selector]);
  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
