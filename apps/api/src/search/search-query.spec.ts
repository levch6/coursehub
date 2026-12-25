import type { CourseCard } from '@coursehub/contracts';
import type { estypes } from '@elastic/elasticsearch';
import {
  buildSearchRequest,
  correctionOf,
  effectiveSort,
  firstWords,
  refineCategories,
  toSearchResponse,
  type SearchQuery,
} from './search-query.js';

const base: SearchQuery = { page: 1, pageSize: 24 };
const sortOf = (request: estypes.SearchRequest) =>
  request.sort as estypes.SortCombinations[];

describe('effectiveSort', () => {
  it('ranks by relevance only when there is a text query', () => {
    expect(effectiveSort({})).toBe('popular');
    expect(effectiveSort({ q: 'python' })).toBe('relevance');
    expect(effectiveSort({ q: '  ', sort: 'relevance' })).toBe('popular');
    expect(effectiveSort({ q: 'python', sort: 'price_asc' })).toBe('price_asc');
  });
});

describe('buildSearchRequest', () => {
  it('matches everything without a text query', () => {
    const request = buildSearchRequest('courses', base);
    expect(request.query).toEqual({ bool: { filter: [] } });
    expect(sortOf(request)[0]).toEqual({
      ratingsCount: { order: 'desc', missing: '_last' },
    });
  });

  it('leaves out courses of inactive platforms, in results and counts', () => {
    const request = buildSearchRequest('courses', base, ['coursera', 'edx']);
    expect(request.query).toEqual({
      bool: { filter: [{ terms: { platform: ['coursera', 'edx'] } }] },
    });
  });

  it('searches the text fuzzily within a field, exactly with more weight, or word by word across fields', () => {
    const request = buildSearchRequest('courses', { ...base, q: ' pyton ' });
    const [must] = request.query!.bool!
      .must as estypes.QueryDslQueryContainer[];
    const [fuzzy, exact, cross] = must!.bool!
      .should as estypes.QueryDslQueryContainer[];
    expect(fuzzy!.multi_match).toMatchObject({
      query: 'pyton',
      type: 'best_fields',
      fuzziness: 'AUTO',
    });
    expect(exact!.multi_match).toMatchObject({ query: 'pyton', boost: 3 });
    expect(exact!.multi_match).not.toHaveProperty('fuzziness');
    expect(fuzzy!.multi_match?.fields).toEqual(
      expect.arrayContaining(['title^4', 'title.en^3', 'title.uk^3']),
    );
    expect(cross!.multi_match).toMatchObject({
      type: 'cross_fields',
      operator: 'and',
    });
    expect(cross!.multi_match?.fields).toEqual(
      expect.arrayContaining(['institution.name^2', 'platformName']),
    );
    expect(sortOf(request)[0]).toBe('_score');
  });

  it('forgives typos in the first twelve words only: each one is expensive', () => {
    const words = Array.from({ length: 30 }, (_, i) => `word${i + 1}`);
    const clauses = (q: string) => {
      const request = buildSearchRequest('courses', { ...base, q });
      const [must] = request.query!.bool!
        .must as estypes.QueryDslQueryContainer[];
      return (must!.bool!.should as estypes.QueryDslQueryContainer[]).map(
        (clause) => clause?.multi_match?.query,
      );
    };
    const long = words.join(' ');
    expect(clauses(long)).toEqual([words.slice(0, 12).join(' '), long, long]);
    const short = words.slice(0, 12).join(' ');
    expect(clauses(short)).toEqual([short, short, short]);
  });

  it('lets Elasticsearch keep the answers of the catalog without a text query', () => {
    expect(buildSearchRequest('courses', base).request_cache).toBe(true);
    expect(
      buildSearchRequest('courses', { ...base, q: 'python' }).request_cache,
    ).toBeUndefined();
  });

  it('returns an empty page past the result window instead of an ES error', () => {
    const request = buildSearchRequest('courses', {
      ...base,
      page: 500,
      pageSize: 24,
    });
    expect(request).toMatchObject({ from: 0, size: 0, track_total_hits: true });
  });

  it('paginates and breaks ties by id', () => {
    const request = buildSearchRequest('courses', {
      ...base,
      page: 3,
      pageSize: 10,
    });
    expect(request).toMatchObject({ from: 20, size: 10 });
    expect(sortOf(request).at(-1)).toEqual({
      id: { order: 'asc', missing: '_last' },
    });
  });

  it('applies filters after aggregation and leaves each facet its own dimension', () => {
    const request = buildSearchRequest('courses', {
      ...base,
      platform: ['coursera'],
      level: ['advanced'],
      free: true,
    });
    const platform = { terms: { platform: ['coursera'] } };
    const level = { terms: { level: ['advanced'] } };
    const free = { term: { isFree: true } };

    expect(request.post_filter?.bool?.filter).toEqual([platform, level, free]);
    expect(request.aggs?.platforms?.filter?.bool?.filter).toEqual([
      level,
      free,
    ]);
    expect(request.aggs?.levels?.filter?.bool?.filter).toEqual([
      platform,
      free,
    ]);
    expect(request.aggs?.free?.filter?.bool?.filter).toEqual([
      { bool: { filter: [platform, level] } },
      free,
    ]);
  });

  it('turns price and rating into ranges', () => {
    const request = buildSearchRequest('courses', {
      ...base,
      priceMax: 1000,
      ratingMin: 4.5,
    });
    expect(request.post_filter?.bool?.filter).toEqual([
      { range: { priceUah: { gte: undefined, lte: 1000 } } },
      { range: { rating: { gte: 4.5 } } },
    ]);
  });
});

describe('toSearchResponse', () => {
  const card = { id: 7, title: 'Python' } as CourseCard;
  const bucket = (key: string, count: number) => ({ key, doc_count: count });
  const response = {
    hits: {
      total: { value: 1, relation: 'eq' },
      hits: [{ _source: { card } }],
    },
    aggregations: {
      platforms: { values: { buckets: [bucket('udemy', 1)] } },
      categories: { values: { buckets: [bucket('programming', 1)] } },
      languages: { values: { buckets: [bucket('en', 1)] } },
      levels: { values: { buckets: [bucket('beginner', 1)] } },
      institutions: {
        values: {
          buckets: [
            {
              ...bucket('ibm', 1),
              name: {
                hits: { hits: [{ _source: { institution: { name: 'IBM' } } }] },
              },
            },
          ],
        },
      },
      free: { doc_count: 0 },
      certificate: { doc_count: 1 },
      price: { min: { value: 505 }, max: { value: 505 } },
    },
  } as unknown as estypes.SearchResponse<{ card: CourseCard }>;

  it('maps hits and facets, keeping empty options visible', () => {
    const result = toSearchResponse(
      response,
      { ...base, language: ['uk'] },
      [
        { code: 'coursera', name: 'Coursera' },
        { code: 'udemy', name: 'Udemy' },
      ],
      [{ name: 'Yale University', slug: 'yale-university' }],
    );

    expect(result).toMatchObject({ items: [card], total: 1, page: 1 });
    expect(result.facets.platforms).toEqual([
      { code: 'coursera', name: 'Coursera', count: 0 },
      { code: 'udemy', name: 'Udemy', count: 1 },
    ]);
    expect(result.facets.languages).toEqual([
      { value: 'en', count: 1 },
      { value: 'uk', count: 0 },
    ]);
    expect(result.facets.levels.map((l) => l.count)).toEqual([1, 0, 0, 0]);
    expect(result.facets.institutions).toEqual([
      { slug: 'ibm', name: 'IBM', count: 1 },
      { slug: 'yale-university', name: 'Yale University', count: 0 },
    ]);
    expect(result.facets).toMatchObject({
      free: 0,
      certificate: 1,
      priceUah: { min: 505, max: 505 },
    });
  });
});

describe('toSearchResponse with a selected institution outside the top', () => {
  it('shows its exact count, not zero', () => {
    const aggregations = {
      platforms: { values: { buckets: [] } },
      categories: { values: { buckets: [] } },
      languages: { values: { buckets: [] } },
      levels: { values: { buckets: [] } },
      institutions: {
        values: { buckets: [] },
        selected: { buckets: [{ key: 'yale-university', doc_count: 4 }] },
      },
      free: { doc_count: 0 },
      certificate: { doc_count: 0 },
      price: { min: { value: null }, max: { value: null } },
    };
    const result = toSearchResponse(
      {
        hits: { total: { value: 4, relation: 'eq' }, hits: [] },
        aggregations,
      } as unknown as estypes.SearchResponse<{ card: CourseCard }>,
      { ...base, institution: ['yale-university'] },
      [],
      [{ name: 'Yale University', slug: 'yale-university' }],
    );
    expect(result.facets.institutions).toEqual([
      { slug: 'yale-university', name: 'Yale University', count: 4 },
    ]);
  });
});

describe('refineCategories', () => {
  const tree = [
    {
      slug: 'programming',
      name: 'Програмування',
      nameEn: 'Programming',
      parentSlug: null,
    },
    {
      slug: 'web-development',
      name: 'Веброзробка',
      nameEn: 'Web development',
      parentSlug: 'programming',
    },
    { slug: 'business', name: 'Бізнес', nameEn: 'Business', parentSlug: null },
  ];

  it('lets a subsection narrow its own section', () => {
    expect(refineCategories(['programming', 'web-development'], tree)).toEqual([
      'web-development',
    ]);
  });

  it('keeps unrelated sections', () => {
    expect(
      refineCategories(['business', 'programming', 'web-development'], tree),
    ).toEqual(['business', 'web-development']);
    expect(refineCategories(undefined, tree)).toBeUndefined();
  });

  it('asks the term suggester for misspelled words only', () => {
    const request = buildSearchRequest('courses', { ...base, q: ' pyton ' });
    expect(request.suggest).toEqual({
      correction: {
        text: 'pyton',
        term: expect.objectContaining({
          field: 'title',
          suggest_mode: 'missing',
        }),
      },
    });
    expect(buildSearchRequest('courses', base).suggest).toBeUndefined();
  });

  it('builds the corrected query from the suggestions, word by word', () => {
    const entry = (text: string, offset: number, option?: string) => ({
      text,
      offset,
      length: text.length,
      options: option ? [{ text: option, score: 0.8, freq: 3 }] : [],
    });
    expect(
      correctionOf(
        {
          suggest: {
            correction: [
              entry('machne', 0, 'machine'),
              entry('lerning', 7, 'learning'),
            ],
          },
        },
        'machne lerning',
      ),
    ).toBe('machine learning');
    expect(
      correctionOf({ suggest: { correction: [entry('python', 0)] } }, 'python'),
    ).toBeUndefined();
    expect(correctionOf({}, 'python')).toBeUndefined();
  });
});

describe('firstWords', () => {
  it('cuts after the n-th word, however the words are separated', () => {
    expect(firstWords('one two three', 2)).toBe('one two');
    expect(firstWords('one-two,три/чотири', 3)).toBe('one-two,три');
    expect(firstWords(' "one" two ', 2)).toBe(' "one" two ');
    expect(firstWords('***', 2)).toBe('***');
    expect(firstWords('', 2)).toBe('');
  });
});
