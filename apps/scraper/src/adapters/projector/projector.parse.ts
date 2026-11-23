import type { RawCourse } from '@coursehub/contracts';
import { z } from 'zod';
import { findJsonLd, metaContent, text } from '../../engine/extract.js';
import { parseRecords, parseResponse } from '../../engine/validate.js';

export const ORIGIN = 'https://prjctr.com';
export const CATALOG = `${ORIGIN}/courses`;

const Faculty = z.object({ name: z.string() });

/** A product of the catalog page's Next.js data. Prices are in kopiyky. */
const Product = z
  .object({
    id: z.number(),
    slug: z.string().min(1),
    name: z.string().min(1),
    type: z.string(),
    price: z.number().nullable(),
    price_per_month: z.number().nullable().optional(),
    amount_of_charges: z.number().nullable().optional(),
    duration_for_view: z.number().nullable().optional(),
    duration_type: z.string().nullable().optional(),
    start_date: z.string().nullable().optional(),
    course_language: z.string().nullable().optional(),
    faculty: Faculty.nullable().optional(),
    faculties: z.array(Faculty).optional(),
  })
  .loose();
export type Product = z.infer<typeof Product>;

const CatalogData = z.object({
  props: z.object({ pageProps: z.object({ courses: z.array(z.unknown()) }) }),
});

const CourseData = z.object({
  props: z.object({
    pageProps: z.object({
      course: z
        .object({
          tutors: z
            .array(
              z
                .object({
                  first_name: z.string().nullable(),
                  last_name: z.string().nullable(),
                })
                .loose(),
            )
            .optional(),
          translation: z
            .object({
              og_description: z.string().nullable().optional(),
              meta_description: z.string().nullable().optional(),
            })
            .loose()
            .nullable()
            .optional(),
        })
        .loose(),
    }),
  }),
});
export type CoursePage = z.infer<
  typeof CourseData
>['props']['pageProps']['course'];

/** The JSON a Next.js page embeds for hydration, or undefined. */
export function nextData(html: string): unknown {
  const match = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(
    html,
  );
  if (!match) return undefined;
  try {
    return JSON.parse(match[1]);
  } catch {
    return undefined;
  }
}

/** Every product of the catalog page; the page's whole catalog is in one response. */
export function parseCatalog(html: string): {
  products: Product[];
  invalid: number;
} {
  const data = parseResponse(nextData(html), CatalogData, CATALOG);
  const { valid, invalid } = parseRecords(
    data.props.pageProps.courses,
    Product,
    CATALOG,
  );
  return { products: valid, invalid: invalid.length };
}

/** The course part of a course page's Next.js data, or undefined when the page has none. */
export function parseCoursePage(
  html: string,
): { course: CoursePage; ld?: Record<string, unknown> } | undefined {
  const parsed = CourseData.safeParse(nextData(html));
  if (!parsed.success) return undefined;
  return {
    course: parsed.data.props.pageProps.course,
    ld: findJsonLd(html, 'Course'),
  };
}

/** Open Graph tags: what a page in Projector's older template (videos, professium programs) has. */
export function parseMeta(
  html: string,
): { description?: string; image?: string } | undefined {
  const description = metaContent(html, 'og:description');
  return description
    ? { description, image: metaContent(html, 'og:image') }
    : undefined;
}

/** Faculties are the topics; "Black Friday" ones are promotions, not topics. */
export function categoriesOf(product: Product): string[] {
  const names = [
    product.faculty?.name,
    ...(product.faculties ?? []).map((f) => f.name),
  ]
    .filter((name): name is string => !!name && !/^black friday/i.test(name))
    .map((name) => name.trim());
  return [...new Set(names)];
}

export function toRawCourse(
  product: Product,
  page: { course: CoursePage; ld?: Record<string, unknown> } | undefined,
  scrapedAt: string,
  meta?: { description?: string; image?: string },
): RawCourse {
  const translation = page?.course.translation;
  const tutors = (page?.course.tutors ?? [])
    .map((t) => [t.first_name, t.last_name].filter(Boolean).join(' ').trim())
    .filter(Boolean);
  const image = page?.ld?.image ?? meta?.image;
  const duration =
    product.duration_for_view && product.duration_type
      ? `${product.duration_for_view} ${product.duration_type}`
      : undefined;
  return {
    externalId: String(product.id),
    url: `${ORIGIN}/course/${product.slug}`,
    title: product.name.trim(),
    description:
      text(translation?.og_description) ??
      text(translation?.meta_description) ??
      text(page?.ld?.description) ??
      meta?.description,
    language: product.course_language ?? undefined,
    durationText: duration,
    instructors: tutors.length ? [...new Set(tutors)] : undefined,
    institution: 'Projector',
    imageUrl: typeof image === 'string' ? image : undefined,
    categories: categoriesOf(product),
    hasCertificate: page?.ld
      ? page.ld.educationalCredentialAwarded !== undefined
      : undefined,
    isFree: product.price === 0,
    price: product.price
      ? { amount: product.price / 100, currency: 'UAH' }
      : null,
    selfPaced: product.type === 'video' ? true : undefined,
    startDate: product.start_date ? product.start_date.slice(0, 10) : undefined,
    scrapedAt,
    raw: {
      type: product.type,
      pricePerMonth: product.price_per_month
        ? product.price_per_month / 100
        : null,
      payments: product.amount_of_charges ?? null,
      classification: product.classification ?? null,
    },
  };
}
