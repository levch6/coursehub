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
