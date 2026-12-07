import { isLocale, type Locale } from './locales';

/**
 * The language of a visitor who opened an address without one (the owner's
 * rule): the one they picked with the switch, else the one of the country
 * their IP address is in (Ukrainian in Ukraine, English, the shared language,
 * everywhere else). Without a country (no database, a local address) the
 * browser's languages decide.
 */
export function chooseLocale({
  chosen,
  country,
  acceptLanguage,
}: {
  chosen: string | undefined;
  country: string | null;
  acceptLanguage: string | null;
}): Locale {
  if (isLocale(chosen)) return chosen;
  if (country) return country === 'UA' ? 'uk' : 'en';
  return prefersUkrainian(acceptLanguage) ? 'uk' : 'en';
}

/**
 * The browser's first choice among Ukrainian, Russian (read by most of the
 * Ukrainian audience) and English is one of the first two.
 */
export function prefersUkrainian(acceptLanguage: string | null): boolean {
  const ranked = (acceptLanguage ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';');
      const q = params.find((p) => p.trim().startsWith('q='));
      return {
        lang: tag.split('-')[0] ?? '',
        q: q ? Number(q.trim().slice(2)) : 1,
      };
    })
    .filter(({ lang, q }) => ['uk', 'ru', 'en'].includes(lang) && q > 0)
    .sort((a, b) => b.q - a.q);
  return ranked[0]?.lang === 'uk' || ranked[0]?.lang === 'ru';
}

/**
 * The visitor's country from `X-Forwarded-For`. Caddy writes the address it
 * was connected from and drops what the client sent; hops after it (private
 * addresses of the Docker network) are not in the database, so the rightmost
 * address with a country is the visitor's.
 */
export function visitorCountry(
  forwardedFor: string | null,
  countryOf: (ip: string) => string | null,
): string | null {
  const hops = (forwardedFor ?? '')
    .split(',')
    .map((hop) => hop.trim())
    .filter(Boolean);
  for (const ip of hops.reverse()) {
    const country = countryOf(ip);
    if (country) return country;
  }
  return null;
}
