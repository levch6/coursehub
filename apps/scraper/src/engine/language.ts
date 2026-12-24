import { eld } from 'eld/extrasmall';

/**
 * The languages looked for: those online courses are taught in. Fewer
 * candidates, fewer odd answers (Norwegian, Catalan) for short texts.
 */
eld.setLanguageSubset(
  'en es fr it pt de nl ru uk ar zh ja ko tr he hi id'.split(' '),
);

/**
 * Fewer letters say nothing certain: "MSDS Central", "UT Austin Video Hub".
 * From here on 99.6% of English snippets are recognised (measured on the
 * catalog's courses whose platform names the language).
 */
const MIN_LETTERS = 30;
/** A paragraph is plenty, and bounds the work on any page. */
const MAX_LENGTH = 2000;

/**
 * The language a course's own texts are written in (ISO 639-1), for a source
 * that does not say it or says it wrong; undefined when they are too short.
 */
export function detectLanguage(
  ...texts: (string | undefined)[]
): string | undefined {
  const text = texts.filter(Boolean).join('. ').slice(0, MAX_LENGTH);
  if ((text.match(/\p{L}/gu)?.length ?? 0) < MIN_LETTERS) return undefined;
  return eld.detect(text).language || undefined;
}
