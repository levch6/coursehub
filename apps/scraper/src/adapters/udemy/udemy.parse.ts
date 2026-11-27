import type { Money, RawCourse } from '@coursehub/contracts';
import { z } from 'zod';
import { parseRecords, parseResponse } from '../../engine/validate.js';

export const ORIGIN = 'https://www.udemy.com';
export const PAGE_SIZE = 60;

/** Top categories of the course catalog, in the order the run walks them (verified ids). */
export const CATEGORIES = [
  { id: 288, name: 'Development' },
  { id: 294, name: 'IT & Software' },
  { id: 269, name: 'Design' },
  { id: 268, name: 'Business' },
  { id: 290, name: 'Marketing' },
  { id: 296, name: 'Personal Development' },
  { id: 328, name: 'Finance & Accounting' },
  { id: 292, name: 'Office Productivity' },
] as const;

/** A category page of Udemy's frontend: its courses by popularity, 60 per page. */
export const categoryPageUrl = (categoryId: number, page: number): string =>
  `${ORIGIN}/api-2.0/discovery-units/all_courses/?p=${page}&page_size=${PAGE_SIZE}&category_id=${categoryId}&source_page=category_page&locale=en_US&sos=pc&fl=cat`;

const DETAIL_FIELDS = [
  'title',
  'url',
  'is_paid',
  'price_detail',
  'discount',
  'headline',
  'locale',
  'avg_rating',
  'num_reviews',
  'num_subscribers',
  'instructional_level',
  'content_info',
  'visible_instructors',
  'primary_category',
  'primary_subcategory',
  'image_480x270',
  'has_certificate',
  'last_update_date',
];

/** One course with its price and current discount. */
export const courseUrl = (id: number): string =>
  `${ORIGIN}/api-2.0/courses/${id}/?fields%5Bcourse%5D=${DETAIL_FIELDS.join(',')}`;

const Item = z
  .object({
    id: z.number(),
    title: z.string().min(1),
    url: z.string().startsWith('/course/'),
  })
  .loose();
export type Item = z.infer<typeof Item>;

const CategoryPage = z.object({
  unit: z.object({
    items: z.array(z.unknown()),
    pagination: z.object({ total_page: z.number() }).loose().optional(),
  }),
});

/** The courses of one category page and how many pages the category has. */
export function parseCategoryPage(
  json: unknown,
  source: string,
): { items: Item[]; totalPages: number } {
  const page = parseResponse(json, CategoryPage, source);
  const { valid } = parseRecords(page.unit.items, Item, source);
  return { items: valid, totalPages: page.unit.pagination?.total_page ?? 1 };
}

const Price = z.object({ amount: z.number(), currency: z.string().length(3) });
const Named = z.object({ title: z.string() }).loose();

const Course = z
  .object({
    id: z.number(),
    title: z.string().min(1),
    url: z.string(),
    is_paid: z.boolean(),
    price_detail: Price.nullable().optional(),
    discount: z
      .object({
        price: Price.optional(),
        list_price: Price.optional(),
        has_discount_saving: z.boolean().optional(),
        discount_percent: z.number().optional(),
        campaign: z
          .object({ end_time: z.string().nullable().optional() })
          .loose()
          .nullable()
          .optional(),
      })
      .loose()
      .nullable()
      .optional(),
    headline: z.string().nullable().optional(),
    locale: z
      .object({
        simple_english_title: z.string().optional(),
        locale: z.string().optional(),
      })
      .loose()
      .nullable()
      .optional(),
    avg_rating: z.number().nullable().optional(),
    num_reviews: z.number().nullable().optional(),
    num_subscribers: z.number().nullable().optional(),
    instructional_level: z.string().nullable().optional(),
    content_info: z.string().nullable().optional(),
    visible_instructors: z
      .array(z.object({ display_name: z.string() }).loose())
      .optional(),
    primary_category: Named.nullable().optional(),
    primary_subcategory: Named.nullable().optional(),
    image_480x270: z.string().nullable().optional(),
    has_certificate: z.boolean().optional(),
    last_update_date: z.string().nullable().optional(),
  })
  .loose();

const money = (price: z.infer<typeof Price>): Money => ({
  amount: price.amount,
  currency: price.currency.toUpperCase(),
});

/**
 * A course from the detail endpoint. The price is what a visitor pays now
 * (with the current deal); the list price is the one before it. Prices follow
 * the visitor's region: details are read through the Ukrainian proxy only, so
 * they come as Ukrainians see them (USD).
 */
export function toRawCourse(json: unknown, scrapedAt: string): RawCourse {
  const result = Course.safeParse(json);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(
      `unexpected course format (${issue.path.join('.')}: ${issue.message})`,
    );
  }
  const c = result.data;
  const discounted =
    c.discount?.has_discount_saving &&
    c.discount.price &&
    c.discount.list_price;
  const price = !c.is_paid
    ? null
    : discounted
      ? money(c.discount!.price!)
      : c.price_detail
        ? money(c.price_detail)
        : null;
  const instructors = (c.visible_instructors ?? [])
    .map((i) => i.display_name.trim())
    .filter(Boolean);
  const categories = [
    c.primary_category?.title,
    c.primary_subcategory?.title,
  ].filter((t): t is string => !!t);

  return {
    externalId: String(c.id),
    url: new URL(c.url, ORIGIN).href,
    title: c.title.trim(),
    description: c.headline?.trim() || undefined,
    language: c.locale?.simple_english_title ?? c.locale?.locale,
    level: c.instructional_level ?? undefined,
    durationText: c.content_info ?? undefined,
    rating: c.avg_rating ? Math.round(c.avg_rating * 100) / 100 : undefined,
    ratingsCount: c.num_reviews ?? undefined,
    instructors: instructors.length ? instructors : undefined,
    imageUrl: c.image_480x270 ?? undefined,
    categories,
    hasCertificate: c.has_certificate,
    isFree: !c.is_paid,
    price,
    listPrice: discounted ? money(c.discount!.list_price!) : null,
    scrapedAt,
    raw: {
      discountPercent: discounted
        ? (c.discount?.discount_percent ?? null)
        : null,
      dealEnds: discounted ? (c.discount?.campaign?.end_time ?? null) : null,
      subscribers: c.num_subscribers ?? null,
      updated: c.last_update_date ?? null,
    },
  };
}
