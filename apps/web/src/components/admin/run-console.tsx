'use client';

import {
  RUN_LOG_MAX_LINES,
  type RunLog,
  type RunLogLine,
} from '@coursehub/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useMessages } from '@/i18n/client';
import { runLogText } from '@/i18n/run-log';
import { api } from '@/lib/client-api';
import { formatter } from '@/lib/format';

const POLL_MS = 1000;
const RETRY_MS = 5000;

type State = 'loading' | 'following' | 'complete' | 'retrying';

/**
 * A run's console: the lines the scraper node and the core wrote, read every
 * second while the run goes on. Stays at the bottom unless scrolled up; once
 * the run closes, the page above it is refreshed (status, counts, stats).
 * One per run: the page gives it the run id as its key.
 */
export function RunConsole({
  runId,
  open: openOnLoad,
}: {
  runId: string;
  open: boolean;
}) {
  const t = useMessages().admin.console;
  const locale = useLocale();
  const router = useRouter();
  const [lines, setLines] = useState<RunLogLine[]>([]);
  const [state, setState] = useState<State>('loading');
  const box = useRef<HTMLDivElement>(null);
  /** The reader is at the bottom: new lines keep it there. */
  const atBottom = useRef(true);
  /** The last line read: a restarted effect reads on from it, never from the start. */
  const cursor = useRef<string | undefined>(undefined);
  /** The page was drawn while the run went on: refresh it once, when the run closes. */
  const refreshOnClose = useRef(openOnLoad);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    async function poll() {
      try {
        const log = await api<RunLog>(
          'GET',
          `/admin/runs/${runId}/log${cursor.current ? `?after=${cursor.current}` : ''}`,
        );
        if (stopped) return;
        const last = log.lines.at(-1);
        if (last) {
          cursor.current = last.id;
          setLines((old) => [...old, ...log.lines].slice(-RUN_LOG_MAX_LINES));
        }
        if (log.open) {
          setState('following');
          // a full page means more is waiting: read it at once
          timer = setTimeout(
            () => void poll(),
            log.lines.length >= 500 ? 0 : POLL_MS,
          );
        } else {
          setState('complete');
          if (refreshOnClose.current) {
            refreshOnClose.current = false;
            router.refresh();
          }
        }
      } catch {
        if (stopped) return;
        setState('retrying');
        timer = setTimeout(() => void poll(), RETRY_MS);
      }
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [runId, router]);

  useEffect(() => {
    const el = box.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const f = formatter(locale);
  const status =
    state === 'following'
      ? t.following
      : state === 'complete'
        ? t.complete
        : state === 'retrying'
          ? t.retrying
          : null;
  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">{t.heading}</h2>
        {status && (
          <span className="font-mono text-xs text-muted">[{status}]</span>
        )}
      </div>
      <p className="mt-1 text-sm text-muted">{t.intro}</p>
      <div
        ref={box}
        role="log"
        aria-label={t.heading}
        // a run reads several pages a second: announcing each would drown a screen reader
        aria-live="off"
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current =
            el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
        }}
        className="mt-4 h-96 overflow-y-auto rounded-lg border border-line bg-background p-3 font-mono text-xs leading-5"
      >
        {lines.length === 0 ? (
          <p className="text-muted">
            {state === 'complete' ? t.empty : t.waiting}
          </p>
        ) : (
          <ol>
            {lines.map((line) => {
              const { text, problem } = runLogText(line.event, locale);
              return (
                <li
                  key={line.id}
                  className="grid grid-cols-[auto_7ch_1fr] gap-x-3"
                >
                  <time dateTime={line.at} className="text-muted">
                    {f.time(line.at)}
                  </time>
                  <span className="text-muted">{t.sources[line.source]}</span>
                  <span
                    className={`[overflow-wrap:anywhere] ${problem ? 'text-danger' : ''}`}
                  >
                    {text}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
