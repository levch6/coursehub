import type { AdapterContext, SourceAdapter } from './source-adapter.js';

/** Live adapters by platform code; platforms without one use their fixtures. */
export const LIVE_ADAPTERS: Record<
  string,
  (context: AdapterContext) => SourceAdapter
> = {};
