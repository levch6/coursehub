import type { Metadata } from 'next';
import type { StaticImageData } from 'next/image';
import previewEn from '@/assets/preview-en.png';
import previewUk from '@/assets/preview-uk.png';
import { INTL_LOCALE, localePath, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { isKnownCover } from './covers';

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

const PREVIEW: Record<Locale, StaticImageData> = {
  uk: previewUk,
  en: previewEn,
};

/**
 * What messengers and social networks show for a link: the page's title and
 * description (Next takes them from the metadata) with the course's cover, or the
 * site's own picture where there is none we know to open.
 */
export function openGraph(
  locale: Locale,
  cover?: string | null,
): NonNullable<Metadata['openGraph']> {
  const { src, width, height } = PREVIEW[locale];
  return {
    type: 'website',
    siteName: 'CourseHub',
    locale: INTL_LOCALE[locale].replace('-', '_'),
    images:
      cover && isKnownCover(cover)
        ? [cover]
        : [{ url: src, width, height, alt: messages[locale].home.title }],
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
