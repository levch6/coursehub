/** Helpers for data embedded in pages, shared by adapters (JSON-LD, ISO 8601 durations, entities). */

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every JSON-LD object of a page: arrays and `@graph` flattened, broken blocks skipped. */
export function jsonLdObjects(html: string): JsonObject[] {
  const objects: JsonObject[] = [];
  const blocks = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const [, text = ''] of blocks) {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      continue;
    }
    const queue: unknown[] = Array.isArray(value)
      ? [...(value as unknown[])]
      : [value];
    while (queue.length) {
      const item = queue.shift();
      if (!isObject(item)) continue;
      objects.push(item);
      const graph = item['@graph'];
      if (Array.isArray(graph)) queue.push(...(graph as unknown[]));
    }
  }
  return objects;
}

/** The first JSON-LD object of a schema.org type (`@type` may be a list). */
export function findJsonLd(html: string, type: string): JsonObject | undefined {
  return jsonLdObjects(html).find((o) => {
    const t = o['@type'];
    return t === type || (Array.isArray(t) && t.includes(type));
  });
}

/** ISO 8601 duration ("PT33H19M51S", "P2DT3H") in hours; null when it is not one. */
export function isoDurationHours(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match =
    /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
      value.trim(),
    );
  if (!match || value.trim() === 'P' || value.trim() === 'PT') return null;
  // an optional group that did not match is undefined, whatever the array's type says
  const part = (group: number) => Number(match[group] ?? 0);
  return part(1) * 24 + part(2) + part(3) / 60 + part(4) / 3600;
}

/** A Map: `&constructor;` in a text must not find a property every object has. */
const ENTITIES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', ' '],
  ['mdash', '—'],
  ['ndash', '–'],
  ['laquo', '«'],
  ['raquo', '»'],
  ['lsquo', '‘'],
  ['rsquo', '’'],
  ['ldquo', '“'],
  ['rdquo', '”'],
  ['hellip', '…'],
  ['bull', '•'],
  ['euro', '€'],
  ['trade', '™'],
]);
/** The Latin letters with accents in the order of their codes, U+00C0 to U+00FF. */
const LATIN =
  `Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml
  Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave
  Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil
  egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde
  ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml`.split(/\s+/);
LATIN.forEach((name, i) => {
  ENTITIES.set(name, String.fromCodePoint(0xc0 + i));
});

/** Decodes the HTML entities that leak into JSON-LD strings ("&amp;", "&#39;"). */
export function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (entity, code: string) => {
      if (code.startsWith('#')) {
        const n =
          code.charAt(1).toLowerCase() === 'x'
            ? Number.parseInt(code.slice(2), 16)
            : Number(code.slice(1));
        // &#0; would put NUL in the data; past U+10FFFF is no character at all
        if (n === 0) return '';
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : entity;
      }
      // the case matters for letters only: &Eacute; is É, &AMP; is still &
      return ENTITIES.get(code) ?? ENTITIES.get(code.toLowerCase()) ?? entity;
    },
  );
}

/** A text field of JSON-LD: decoded, trimmed, undefined when empty. */
export function text(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  // a run of whitespace that holds line breaks becomes one break (and keeps what
  // follows the last one); matching whole runs keeps it linear, unlike /\s+\n/
  const result = decodeEntities(value)
    .replace(/\s+/g, (run) => {
      const last = run.lastIndexOf('\n');
      return last === -1 ? run : `\n${run.slice(last + 1)}`;
    })
    .trim();
  return result || undefined;
}

/** `<loc>` URLs of a sitemap or sitemap index. */
export function sitemapLocations(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(([, url = '']) =>
    decodeEntities(url),
  );
}

/** The content of a `<meta property|name="…">` tag (Open Graph and the like), decoded. */
export function metaContent(html: string, key: string): string | undefined {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const name = /\b(?:property|name)=["']([^"']+)["']/i.exec(tag)?.[1];
    if (name?.toLowerCase() !== key.toLowerCase()) continue;
    const content = /\bcontent=["']([^"']*)["']/i.exec(tag)?.[1];
    return text(content);
  }
  return undefined;
}

/** Plain text from a fragment of HTML: paragraphs and line breaks become new lines. */
export function htmlToText(html: string | undefined): string | undefined {
  if (!html) return undefined;
  const plain = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^<>]+>/g, '');
  return text(
    plain
      .replace(/[ \t]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n'),
  );
}
