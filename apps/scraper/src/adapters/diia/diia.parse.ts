import type { RawCourse } from '@coursehub/contracts';
import { unflatten } from 'devalue';
import { z } from 'zod';
import { htmlToText, text } from '../../engine/extract.js';
import { parseRecords, parseResponse } from '../../engine/validate.js';

export const ORIGIN = 'https://osvita.diia.gov.ua';
export const catalogUrl = (page: number): string =>
  `${ORIGIN}/courses${page > 1 ? `?page=${page}` : ''}`;

/** Nuxt 3 wraps reactive state in these types; as data they are their plain values. */
const IDENTITY = (value: unknown) => value;
const REVIVERS = {
  ShallowReactive: IDENTITY,
  Reactive: IDENTITY,
  Ref: IDENTITY,
  ShallowRef: IDENTITY,
  EmptyRef: () => undefined,
  EmptyShallowRef: () => undefined,
  NuxtError: IDENTITY,
  Island: IDENTITY,
};

/** The state a Nuxt 3 page embeds (`__NUXT_DATA__`, devalue format), read as data, never run. */
export function nuxtData(html: string): unknown {
  const match = /<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(
    html,
  );
  if (!match) return undefined;
  try {
    return unflatten(
      JSON.parse(match[1] ?? '') as number | unknown[],
      REVIVERS,
    );
  } catch {
    return undefined;
  }
}

const Block = z
  .object({
    id: z.string(),
    attributes: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();
const PageData = z.object({
  data: z.record(z.string(), z.unknown()),
});

/** The blocks of the page's CMS data (`data["pageData:/…"].blocks`). */
function pageBlocks(state: unknown, source: string): z.infer<typeof Block>[] {
  const { data } = parseResponse(state, PageData, source);
  const key = Object.keys(data).find((k) => k.startsWith('pageData:'));
  const page = parseResponse(
    key ? data[key] : undefined,
    z.object({ blocks: z.array(Block) }).loose(),
    source,
  );
  return page.blocks;
}

const Item = z
  .object({
    id: z.number(),
    label: z.string().min(1),
    description: z.string().nullable().optional(),
    url: z.string().startsWith('/'),
    type: z.object({ id: z.string() }).loose().optional(),
  })
  .loose();
export type Item = z.infer<typeof Item>;

const Catalog = z.object({
  items: z.array(z.unknown()),
  meta: z
    .object({ pageCount: z.number(), totalCount: z.number().optional() })
    .loose(),
});

/** One catalog page: its courses (educational series) and the page count. */
export function parseCatalogPage(
  html: string,
  source: string,
): { items: Item[]; pageCount: number } {
  const blocks = pageBlocks(nuxtData(html), source);
  const listing = blocks
    .map(
      (b) =>
        (b.attributes as { dynamicItems?: unknown } | undefined)?.dynamicItems,
    )
    .find(Boolean);
  const catalog = parseResponse(listing, Catalog, source);
  const { valid } = parseRecords(catalog.items, Item, source);
  return {
    items: valid.filter((i) => (i.type?.id ?? 'course') === 'course'),
    pageCount: catalog.meta.pageCount,
  };
}

const Property = z.object({ label: z.string(), value: z.unknown() });
const Named = z.object({ name: z.string() }).loose();
const Labelled = z.object({ label: z.string() }).loose();

/** 1 ECTS credit is 30 hours of study. */
const HOURS_PER_ECTS = 30;

/** A course page: description, properties (topic, languages, ECTS), program, experts, partners. */
export function parseCoursePage(
  html: string,
  item: Item,
  scrapedAt: string,
): RawCourse | undefined {
  let blocks: z.infer<typeof Block>[];
  try {
    blocks = pageBlocks(nuxtData(html), item.url);
  } catch {
    return undefined;
  }
  const attributes = (id: string) =>
    blocks.find((b) => b.id === id)?.attributes;
  const description = attributes('EducationMaterialDescription');
  if (!description) return undefined;

  const properties = new Map(
    z
      .array(Property)
      .catch([])
      .parse(description.properties)
      .map(
        (p) =>
          [
            p.label.replace(/:\s*$/, '').trim(),
            typeof p.value === 'string' ? p.value.trim() : '',
          ] as const,
      ),
  );
  const list = (label: string) =>
    (properties.get(label) ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  const ects = Number((properties.get('Бали ЄКТС') ?? '').replace(',', '.'));
  const experts = z
    .array(Named)
    .catch([])
    .parse(attributes('EducationMaterialExperts')?.items)
    .map((e) => e.name.trim());
  const partners = z
    .array(Labelled)
    .catch([])
    .parse(attributes('EducationMaterialPartners')?.items)
    .map((p) => p.label.trim());
  const lessons = z
    .array(Labelled)
    .catch([])
    .parse(attributes('CourseProgram')?.lessons)
    .map((l) => l.label.trim());
  const main = (description.description as { main?: string } | undefined)?.main;
  const image = (
    attributes('EducationMaterialHeader')?.image as
      { originalSrc?: string } | undefined
  )?.originalSrc;

  return {
    externalId: String(item.id),
    url: new URL(item.url, ORIGIN).href,
    title: item.label.trim(),
    description: htmlToText(main) ?? text(item.description ?? undefined),
    syllabus: lessons.length ? lessons : undefined,
    language: list('Доступні мови')[0],
    durationText:
      ects > 0
        ? `${Math.round(ects * HOURS_PER_ECTS * 10) / 10} год`
        : undefined,
    instructors: experts.length ? experts : undefined,
    institution: partners[0],
    imageUrl: image ? new URL(image, ORIGIN).href : undefined,
    categories: list('Тема'),
    isFree: true,
    price: null,
    selfPaced: true,
    scrapedAt,
    raw: {
      ects: ects || null,
      audience: list('Для кого'),
      languages: list('Доступні мови'),
      partners,
    },
  };
}
