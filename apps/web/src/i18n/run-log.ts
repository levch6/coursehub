import type { RunLogEvent } from '@coursehub/contracts';
import { formatter } from '@/lib/format';
import { INTL_LOCALE, type Locale } from './locales';
import { messages } from './messages';
import { runMessageInEnglish } from './run-messages';

/** One console line in the page's language; `problem` lines are set apart. */
export interface RunLogText {
  text: string;
  problem: boolean;
}

/**
 * Words a run's console event. The scraper's own messages (HTTP errors,
 * parsing) are technical English in both languages; the core's are
 * Ukrainian and go through the same table as the run's message.
 */
export function runLogText(event: RunLogEvent, locale: Locale): RunLogText {
  const t = messages[locale].admin.console;
  const statuses = messages[locale].admin.statuses;
  const stats = messages[locale].admin.stats;
  const f = formatter(locale);
  const number = new Intl.NumberFormat(INTL_LOCALE[locale], {
    maximumFractionDigits: 1,
  });
  const core = (text: string) =>
    locale === 'en' ? runMessageInEnglish(text) : text;
  const seconds = (ms: number) =>
    ms < 60_000
      ? stats.seconds(number.format(ms / 1000))
      : stats.minutes(
          String(Math.floor(ms / 60_000)),
          String(Math.round((ms % 60_000) / 1000)),
        );
  const size = (bytes: number) =>
    bytes < 1024 * 1024
      ? stats.kb(number.format(bytes / 1024))
      : stats.mb(number.format(bytes / 1024 / 1024));
  const line = (text: string, problem = false) => ({ text, problem });
  const parts = (...items: Array<string | false>) =>
    items.filter((item) => item !== false).join(' · ');

  switch (event.kind) {
    case 'queued':
      return line(
        event.sample
          ? t.queuedSample(f.courses(event.maxCourses))
          : t.queued(f.courses(event.maxCourses)),
      );
    case 'start':
      return line(
        t.start(
          [
            event.mode === 'fixture'
              ? t.fixture
              : event.viaProxy
                ? t.liveViaProxy
                : t.live,
            event.maxCourses !== null && t.upTo(f.courses(event.maxCourses)),
          ]
            .filter((item) => item !== false)
            .join(', '),
        ),
      );
    case 'request':
      return line(
        parts(
          `${event.status === 'network' ? t.network : event.status} ${event.url}`,
          stats.ms(f.amount(event.ms)),
          size(event.bytes),
          event.waitedMs >= 100 && t.waited(seconds(event.waitedMs)),
          event.attempt > 1 && t.attempt(String(event.attempt)),
        ),
        event.status === 'network' || event.status >= 400,
      );
    case 'listed':
      return line(
        [
          t.listed(f.courses(event.listed), f.amount(event.toRead)),
          event.reused > 0 && t.reused(f.amount(event.reused)),
          event.skipped > 0 && t.skipped(f.amount(event.skipped)),
        ]
          .filter((item) => item !== false)
          .join(', '),
      );
    case 'read':
      return line(
        parts(
          t.read(event.title),
          event.price
            ? f.money(event.price.amount, event.price.currency)
            : event.free && t.free,
        ),
      );
    case 'failed':
      return line(
        t.failed(parts(event.url || false, core(event.message))),
        true,
      );
    case 'sent':
      return line(
        t.sent(
          String(event.batch),
          f.courses(event.courses),
          f.amount(event.errors),
        ),
      );
    case 'stopped':
      return line(t.stopped(t.stopReasons[event.reason], event.message), true);
    case 'done':
      return line(t.done(f.amount(event.requests), seconds(event.durationMs)));
    case 'staged':
      return line(
        t.staged(
          String(event.batch),
          f.courses(event.courses),
          f.amount(event.errors),
        ),
      );
    case 'priced':
      return line(
        t.priced(
          event.title,
          f.money(event.original.amount, event.original.currency),
          f.uah(event.uah),
        ),
      );
    case 'closed': {
      const ok = event.status === 'ok';
      return line(
        parts(
          t.closed(statuses[event.status]),
          ok &&
            [
              t.counts(
                f.amount(event.created),
                f.amount(event.updated),
                f.amount(event.unchanged),
              ),
              event.hidden > 0 && t.hidden(f.amount(event.hidden)),
            ]
              .filter((item) => item !== false)
              .join(', '),
          // the run's notes, one per line on the run page
          ...(event.message ? core(event.message).split('\n') : []),
        ),
        !ok,
      );
    }
    case 'followUp':
      return line(t.followUp);
  }
}
