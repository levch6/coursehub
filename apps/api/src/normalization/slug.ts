import { createHash } from 'node:crypto';

// Ukrainian national transliteration (2010); the second value is used at the start of a word
const UK: Record<string, string | [string, string]> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'h',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: ['ie', 'ye'],
  ж: 'zh',
  з: 'z',
  и: 'y',
  і: 'i',
  ї: ['i', 'yi'],
  й: ['i', 'y'],
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ь: '',
  ю: ['iu', 'yu'],
  я: ['ia', 'ya'],
};

export function transliterate(text: string): string {
  let result = '';
  let wordStart = true;
  for (const char of text.toLowerCase()) {
    const mapped = UK[char];
    if (mapped === undefined) {
      result += char;
      wordStart = !/\p{L}/u.test(char);
      continue;
    }
    result += Array.isArray(mapped) ? mapped[wordStart ? 1 : 0] : mapped;
    wordStart = false;
  }
  return result;
}

/** "КПІ ім. Ігоря Сікорського" → "kpi-im-ihoria-sikorskoho". */
export function slugify(text: string): string {
  return transliterate(text)
    .replace(/['’ʼ`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, ''); // single dashes by now
}

/** slugify() that is never empty: a name in another script gets a stable hash. */
export function stableSlug(text: string): string {
  return (
    slugify(text) ||
    `x-${createHash('sha1').update(text).digest('hex').slice(0, 10)}`
  );
}
