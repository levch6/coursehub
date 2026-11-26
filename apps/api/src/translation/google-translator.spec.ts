import { describe, expect, it } from 'vitest';
import { GoogleTranslator } from './google-translator.js';

const respond = (translations: object[]) =>
  (() =>
    Promise.resolve(
      new Response(JSON.stringify({ data: { translations } })),
    )) as unknown as typeof fetch;

describe('GoogleTranslator', () => {
  it('returns a text detected in the target language as it is', async () => {
    const translator = new GoogleTranslator(
      'key',
      respond([
        { translatedText: 'Learn Python.', detectedSourceLanguage: 'es' },
        { translatedText: 'Learn business!', detectedSourceLanguage: 'en' },
        { translatedText: 'Hello', detectedSourceLanguage: 'zh-CN' },
      ]),
    );

    expect(
      await translator.translate(
        ['Aprende Python.', 'Learn business.', '你好'],
        null,
        'en',
      ),
    ).toEqual(['Learn Python.', 'Learn business.', 'Hello']);
  });

  it('fails when the answer does not match the texts sent', async () => {
    const translator = new GoogleTranslator('key', respond([]));
    await expect(translator.translate(['a'], 'en', 'uk')).rejects.toThrow(
      'translation failed',
    );
  });
});
