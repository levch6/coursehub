import {
  COURSE_LEVELS,
  type CourseCard,
  type CourseSort,
  type InstitutionFacet,
  type InstitutionRef,
  type PlatformRef,
  type SearchResponse,
} from '@coursehub/contracts';
import type { estypes } from '@elastic/elasticsearch';
import type { ListCoursesQuery } from '../catalog/dto/list-courses.query.js';

export type SearchQuery = Pick<
  ListCoursesQuery,
  | 'q'
  | 'platform'
  | 'language'
  | 'level'
  | 'category'
  | 'institution'
  | 'priceMin'
  | 'priceMax'
  | 'ratingMin'
  | 'free'
  | 'certificate'
  | 'sort'
  | 'page'
  | 'pageSize'
>;

type Query = estypes.QueryDslQueryContainer;
type Dimension =
  | 'platform'
  | 'category'
  | 'language'
  | 'level'
  | 'institution'
  | 'free'
  | 'certificate'
  | 'price'
  | 'rating';

/** Where the text is looked for, with weights: the title matters most. */
const TEXT_FIELDS = [
  'title^4',
  'title.en^3',
  'title.uk^3',
  'titleEn^3',
  'institution.name^2',
  'sourceCategories^1.5',
  'instructors^1.5',
  'description',
  'description.en',
  'description.uk',
  'descriptionUk',
  'descriptionEn',
];

/**
 * A query whose words sit in different fields ("python кпі", "python coursera"):
 * every word must be found, in any of them. Fields sharing one analyzer, so the
 * words are matched across them as one blended field.
 */
const CROSS_FIELDS = [
  'title^4',
  'institution.name^2',
  'platformName',
  'sourceCategories^1.5',
  'instructors^1.5',
];

const INSTITUTION_FACET_SIZE = 15;

/** ES refuses to page past index.max_result_window. */
const MAX_RESULT_WINDOW = 10_000;

const desc = (field: string): estypes.SortCombinations => ({
  [field]: { order: 'desc', missing: '_last' },
});
const asc = (field: string): estypes.SortCombinations => ({
  [field]: { order: 'asc', missing: '_last' },
});

const SORTS: Record<CourseSort, estypes.SortCombinations[]> = {
  relevance: ['_score', desc('ratingsCount')],
  popular: [desc('ratingsCount'), desc('rating')],
  rating: [desc('rating'), desc('ratingsCount')],
  price_asc: [asc('priceUah')],
  price_desc: [desc('priceUah')],
  newest: [desc('firstSeenAt')],
};

/** Relevance by default when there is a text query, popularity otherwise. */
export function effectiveSort(
  query: Pick<SearchQuery, 'q' | 'sort'>,
): CourseSort {
  const hasText = Boolean(query.q?.trim());
  if (!query.sort || (query.sort === 'relevance' && !hasText)) {
    return hasText ? 'relevance' : 'popular';
  }
  return query.sort;
}

function filtersOf(query: SearchQuery): Partial<Record<Dimension, Query>> {
  const filters: Partial<Record<Dimension, Query>> = {};
  if (query.platform)
    filters.platform = { terms: { platform: query.platform } };
  if (query.language)
    filters.language = { terms: { language: query.language } };
  if (query.level) filters.level = { terms: { level: query.level } };
  if (query.category) {
    filters.category = { terms: { categories: query.category } };
  }
  if (query.institution) {
    filters.institution = { terms: { 'institution.slug': query.institution } };
  }
  if (query.free) filters.free = { term: { isFree: true } };
  if (query.certificate)
    filters.certificate = { term: { hasCertificate: true } };
  if (query.priceMin !== undefined || query.priceMax !== undefined) {
    filters.price = {
      range: { priceUah: { gte: query.priceMin, lte: query.priceMax } },
    };
  }
  if (query.ratingMin !== undefined) {
    filters.rating = { range: { rating: { gte: query.ratingMin } } };
  }
  return filters;
}

const allBut = (
  filters: Partial<Record<Dimension, Query>>,
  skip?: Dimension,
): Query => ({
  bool: {
    filter: Object.entries(filters)
      .filter(([dimension]) => dimension !== skip)
      .map(([, filter]) => filter),
  },
});

/**
 * Typos are forgiven in this many words. Each one makes Elasticsearch look for every
 * similar word in every field: 30 words took it half a second, the rest of the query
 * a few milliseconds. People type fewer; a pasted sentence finds its courses by these.
 */
const FUZZY_WORDS = 12;

/** The text up to the end of its n-th word, words as the analyzers split them. */
export function firstWords(text: string, n: number): string {
  let end = text.length;
  let count = 0;
  for (const word of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    count++;
    if (count > n) return text.slice(0, end);
    end = word.index + word[0].length;
  }
  return text;
}

/**
 * Typo-tolerant within a field, or every word across fields; the words as
 * typed rank above their typo-tolerant neighbours.
 */
function textQuery(text: string): Query {
  const withinField = {
    query: text,
    fields: TEXT_FIELDS,
    type: 'best_fields' as const,
    // all words of a short query, three in four of a long one
    minimum_should_match: '2<75%',
  };
  return {
    bool: {
      should: [
        {
          multi_match: {
            ...withinField,
            query: firstWords(text, FUZZY_WORDS),
            // "pyton" → python, "програмуваня" → програмування
            fuzziness: 'AUTO',
            prefix_length: 1,
          },
        },
        // otherwise a near miss in a title beats the word itself in a
        // description: "bullying" found "Building …" before courses on bullying
        { multi_match: { ...withinField, boost: 3 } },
        {
          multi_match: {
            query: text,
            fields: CROSS_FIELDS,
            type: 'cross_fields',
            operator: 'and',
          },
        },
      ],
      minimum_should_match: 1,
    },
  };
}

/**
 * Filters go to post_filter, and every facet counts with all filters except its
 * own (disjunctive faceting): ticking "Coursera" keeps the other platforms' counts.
 * Courses of platforms outside `activePlatforms` are left out of results and counts.
 */
export function buildSearchRequest(
  index: string,
  query: SearchQuery,
  activePlatforms?: string[],
): estypes.SearchRequest {
  const text = query.q?.trim();
  const filters = filtersOf(query);
  const visible: Query[] = activePlatforms
    ? [{ terms: { platform: activePlatforms } }]
    : [];
  const from = (query.page - 1) * query.pageSize;
  // a page past the window is simply empty: totals and facets still come back
  const beyondWindow = from + query.pageSize > MAX_RESULT_WINDOW;
  const facet = (
    dimension: Dimension,
    aggs: Record<string, estypes.AggregationsAggregationContainer>,
  ): estypes.AggregationsAggregationContainer => ({
    filter: allBut(filters, dimension),
    aggs,
  });
  const flagCount = (
    dimension: Dimension,
    flag: Query,
  ): estypes.AggregationsAggregationContainer => ({
    filter: { bool: { filter: [allBut(filters, dimension), flag] } },
  });

  return {
    index,
    from: beyondWindow ? 0 : from,
    size: beyondWindow ? 0 : query.pageSize,
    track_total_hits: true,
    // the catalog without a text query is asked for again and again: Elasticsearch keeps the
    // answer until the index changes (by itself it does so only for requests without hits)
    ...(!text && { request_cache: true }),
    _source: ['card'],
    query: {
      bool: {
        filter: visible,
        ...(text
          ? {
              must: [textQuery(text)],
              should: [
                { match_phrase: { title: { query: text, slop: 2, boost: 2 } } },
              ],
            }
          : {}),
      },
    },
    post_filter: allBut(filters),
    // what the visitor most likely meant, shown above the results ("pyton" → "python")
    ...(text && {
      suggest: {
        correction: {
          text,
          term: {
            field: 'title',
            suggest_mode: 'missing',
            min_word_length: 3,
            max_edits: 2,
          },
        },
      },
    }),
    aggs: {
      platforms: facet('platform', {
        values: { terms: { field: 'platform', size: 50 } },
      }),
      categories: facet('category', {
        values: { terms: { field: 'categories', size: 200 } },
      }),
      languages: facet('language', {
        values: { terms: { field: 'language', size: 50 } },
      }),
      levels: facet('level', {
        values: { terms: { field: 'level', size: COURSE_LEVELS.length } },
      }),
      institutions: facet('institution', {
        values: {
          terms: { field: 'institution.slug', size: INSTITUTION_FACET_SIZE },
          aggs: {
            name: { top_hits: { size: 1, _source: ['institution.name'] } },
          },
        },
        // exact counts for the selected ones, even outside the top buckets
        ...(query.institution && {
          selected: {
            terms: {
              field: 'institution.slug',
              include: query.institution,
              size: query.institution.length,
            },
          },
        }),
      }),
      free: flagCount('free', { term: { isFree: true } }),
      certificate: flagCount('certificate', { term: { hasCertificate: true } }),
      price: facet('price', {
        min: { min: { field: 'priceUah' } },
        max: { max: { field: 'priceUah' } },
      }),
    },
    sort: [...SORTS[effectiveSort(query)], asc('id')],
  };
}

interface Bucket {
  key: string;
  doc_count: number;
}
interface TermsFacet {
  values: { buckets: Bucket[] };
}
interface InstitutionBucket extends Bucket {
  name: {
    hits: { hits: Array<{ _source?: { institution?: { name: string } } }> };
  };
}
interface Aggregations {
  platforms: TermsFacet;
  categories: TermsFacet;
  languages: TermsFacet;
  levels: TermsFacet;
  institutions: {
    values: { buckets: InstitutionBucket[] };
    selected?: { buckets: Bucket[] };
  };
  free: { doc_count: number };
  certificate: { doc_count: number };
  price: { min: { value: number | null }; max: { value: number | null } };
}

const counts = (facet: TermsFacet) =>
  new Map(facet.values.buckets.map((b) => [b.key, b.doc_count]));

export interface CategoryInfo {
  slug: string;
  name: string;
  nameEn: string;
  parentSlug: string | null;
}

/**
 * A section ticked together with one of its subsections means the subsection:
 * "Програмування" + "Веброзробка" narrows to web development instead of
 * staying at all programming (filters within a dimension are OR-ed).
 */
export function refineCategories(
  selected: string[] | undefined,
  categories: CategoryInfo[],
): string[] | undefined {
  if (!selected) return selected;
  const parentsWithChild = new Set(
    categories
      .filter((c) => c.parentSlug && selected.includes(c.slug))
      .map((c) => c.parentSlug),
  );
  return selected.filter((slug) => !parentsWithChild.has(slug));
}

/**
 * @param categories the whole tree: listed even with 0 results
 * @param platforms all active platforms: listed even with 0 results
 * @param selectedInstitutions selected ones outside the top buckets stay visible
 */
export function toSearchResponse(
  response: estypes.SearchResponse<{ card: CourseCard }>,
  query: SearchQuery,
  platforms: PlatformRef[],
  selectedInstitutions: InstitutionRef[] = [],
  categories: CategoryInfo[] = [],
): SearchResponse {
  const aggs = response.aggregations as unknown as Aggregations;
  const total = response.hits.total;

  const platformCounts = counts(aggs.platforms);
  const categoryCounts = counts(aggs.categories);
  const languageCounts = counts(aggs.languages);
  for (const language of query.language ?? []) {
    if (!languageCounts.has(language)) languageCounts.set(language, 0);
  }
  const levelCounts = counts(aggs.levels);

  const institutions: InstitutionFacet[] = aggs.institutions.values.buckets.map(
    (b) => ({
      slug: b.key,
      name: b.name.hits.hits[0]?._source?.institution?.name ?? b.key,
      count: b.doc_count,
    }),
  );
  const selectedCounts = new Map(
    (aggs.institutions.selected?.buckets ?? []).map((b) => [
      b.key,
      b.doc_count,
    ]),
  );
  for (const selected of selectedInstitutions) {
    if (!institutions.some((i) => i.slug === selected.slug)) {
      institutions.push({
        ...selected,
        count: selectedCounts.get(selected.slug) ?? 0,
      });
    }
  }

  const correctedQuery = correctionOf(response, query.q);
  return {
    ...(correctedQuery && { correctedQuery }),
    items: response.hits.hits.flatMap((hit) =>
      hit._source ? [hit._source.card] : [],
    ),
    total: typeof total === 'number' ? total : (total?.value ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    facets: {
      platforms: platforms.map((p) => ({
        ...p,
        count: platformCounts.get(p.code) ?? 0,
      })),
      categories: categories.map((c) => ({
        ...c,
        count: categoryCounts.get(c.slug) ?? 0,
      })),
      languages: [...languageCounts]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
      levels: COURSE_LEVELS.map((value) => ({
        value,
        count: levelCounts.get(value) ?? 0,
      })),
      institutions,
      free: aggs.free.doc_count,
      certificate: aggs.certificate.doc_count,
      priceUah: {
        min: aggs.price.min.value ?? 0,
        max: aggs.price.max.value ?? 0,
      },
    },
  };
}

/** The query with each misspelled word replaced by the term suggester's best option. */
export function correctionOf(
  response: Pick<estypes.SearchResponse, 'suggest'>,
  q: string | undefined,
): string | undefined {
  const text = q?.trim();
  const entries = response.suggest?.correction;
  if (!text || !entries) return undefined;
  let corrected = text;
  // from the end, so earlier offsets stay valid while later words change length
  for (const entry of [...entries].sort((a, b) => b.offset - a.offset)) {
    const options = entry.options as estypes.SearchTermSuggestOption[];
    const best = options[0]?.text;
    if (!best) continue;
    corrected =
      corrected.slice(0, entry.offset) +
      best +
      corrected.slice(entry.offset + entry.length);
  }
  return corrected.toLowerCase() === text.toLowerCase() ? undefined : corrected;
}
