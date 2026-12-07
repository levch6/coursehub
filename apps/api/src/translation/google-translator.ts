/** Translates texts; one implementation per provider. */
export interface Translator {
  readonly provider: string;
  /**
   * `from: null` lets the provider detect the source language; a text it finds
   * already in the target language comes back as it is (a platform's language
   * label can be wrong).
   */
  translate(
    texts: string[],
    from: string | null,
    to: string,
  ): Promise<string[]>;
}

const ENDPOINT = 'https://translation.googleapis.com/language/translate/v2';

/**
 * The provider refused the texts themselves (HTTP 400 or 413): sending them
 * again changes nothing. Any other failure (5xx, 429, a quota, the network)
 * is the provider's, and the texts wait for the next pass.
 */
export class TranslationRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TranslationRefusedError';
  }
}

/**
 * Google Cloud Translation (Basic, NMT). The key is restricted to the core
 * server's IP and to this API; it travels in a header, never in a URL.
 */
export class GoogleTranslator implements Translator {
  readonly provider = 'google';

  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async translate(
    texts: string[],
    from: string | null,
    to: string,
  ): Promise<string[]> {
    const response = await this.fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify({
        q: texts,
        ...(from && { source: from }),
        target: to,
        format: 'text',
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await response.json().catch(() => null)) as {
      data?: {
        translations?: {
          translatedText: string;
          detectedSourceLanguage?: string;
        }[];
      };
      error?: { message?: string };
    } | null;
    const translations = body?.data?.translations;
    if (!response.ok || !translations || translations.length !== texts.length) {
      const message = `translation failed: HTTP ${response.status}${body?.error?.message ? ` (${body.error.message})` : ''}`;
      throw response.status === 400 || response.status === 413
        ? new TranslationRefusedError(message)
        : new Error(message);
    }
    // "zh-CN", "en": the language part is what the target is compared with
    return translations.map((t, i) =>
      t.detectedSourceLanguage?.split('-')[0] === to
        ? (texts[i] ?? t.translatedText)
        : t.translatedText,
    );
  }
}
