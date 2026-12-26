import { CourseraAdapter } from './coursera/coursera.adapter.js';
import { DiiaAdapter } from './diia/diia.adapter.js';
import { EderaAdapter } from './edera/edera.adapter.js';
import { EdxAdapter } from './edx/edx.adapter.js';
import { ProjectorAdapter } from './projector/projector.adapter.js';
import { PrometheusAdapter } from './prometheus/prometheus.adapter.js';
import { UdemyAdapter } from './udemy/udemy.adapter.js';
import type { HttpClientOptions } from '../engine/http-client.js';
import type { AdapterContext, SourceAdapter } from './source-adapter.js';

/** Live adapters by platform code; platforms without one use their fixtures. */
export const LIVE_ADAPTERS: Record<
  string,
  (context: AdapterContext) => SourceAdapter
> = {
  coursera: (context) => new CourseraAdapter(context),
  diia: (context) => new DiiaAdapter(context),
  edera: (context) => new EderaAdapter(context),
  edx: (context) => new EdxAdapter(context),
  projector: (context) => new ProjectorAdapter(context),
  prometheus: (context) => new PrometheusAdapter(context),
  udemy: (context) => new UdemyAdapter(context),
};

/**
 * HTTP settings of a source that differ from the engine defaults; each is an
 * owner's decision recorded in the source notes.
 */
export const LIVE_HTTP_OPTIONS: Record<
  string,
  Pick<HttpClientOptions, 'crawlDelayOverrides'>
> = {
  // robots.txt asks every bot for 10 s; the owner chose the engine's usual
  // 1 s minimum (2026-11-25), still one request at a time and adaptive
  edx: { crawlDelayOverrides: { 'www.edx.org': 1 } },
};

/** What a run does when its platform's outbound proxy is not set or does not answer. */
export type WhenProxyDown =
  /** The direct IP is refused: stop with "unavailable", the catalog stays. */
  | 'stop'
  /**
   * The direct IP works but sees another region's prices: list the courses
   * directly and only confirm the known ones; their details and prices stay
   * from the last run through the proxy, new courses wait for the next one.
   */
  | 'list-only';

/**
 * Sources read through their own proxy (`SCRAPER_PROXY_<CODE>`, owner decisions):
 * the address that proves the proxy works, and the fallback when it does not.
 * A proxied source without an entry stops, like `stop`. While a source has no
 * proxy at all, `SCRAPER_PROXY_<CODE>=direct` reads it from the server's own
 * address (prices of that region), and its fallback is not used.
 */
export const PROXIED_SOURCES: Record<
  string,
  { probe: string; whenDown: WhenProxyDown }
> = {
  // Cloudflare refuses datacenter IPs (2026-11-25)
  prometheus: {
    probe: 'https://prometheus.org.ua/robots.txt',
    whenDown: 'stop',
  },
  // regional prices: Ukrainian visitors pay in USD, the server in Warsaw sees PLN (2026-11-26)
  udemy: { probe: 'https://www.udemy.com/robots.txt', whenDown: 'list-only' },
};
