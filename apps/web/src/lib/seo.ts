import type { Metadata } from 'next';
import { localePath, type Locale } from '@/i18n/locales';

/**
 * The page's own address and its other-language twin for search engines
 * (canonical and hreflang). `x-default` is the address without a language:
 * it sends each visitor to theirs, which is what Google means by it. Query
 * strings are left out, so filtered catalog pages point to the catalog.
 */
export function languageAlternates(
  locale: Locale,
  path: string,
): NonNullable<Metadata['alternates']> {
  return {
    canonical: localePath(locale, path),
    languages: {
      uk: localePath('uk', path),
      en: localePath('en', path),
      'x-default': path,
    },
  };
}

/** Pages that are someone's own or a step of a form: never in search results. */
export const NOINDEX: Metadata['robots'] = { index: false, follow: true };

/** A description for search results and link previews: whole words, about 160 characters. */
export function snippet(text: string | null | undefined, max = 160) {
  if (!text) return undefined;
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  let end = cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : cut.length;
  // no punctuation right before the ellipsis
  while (end > 0 && ',;:.-–—'.includes(cut.charAt(end - 1))) end--;
  return `${cut.slice(0, end)}…`;
}
