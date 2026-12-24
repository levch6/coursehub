import { detectLanguage } from './language.js';

describe('detectLanguage', () => {
  it.each([
    ['en', 'Finance for Non-finance Professionals'],
    ['es', 'Habilidades comunicativas para el aula universitaria'],
    ['fr', 'Regards croisés sur les migrations: comprendre les parcours'],
    ['de', 'Die Menschheit steht vor grossen globalen Herausforderungen'],
    ['ru', 'Управление комплаенс-рисками в налоговом администрировании'],
    ['uk', 'Курс для вчителів, які хочуть зробити уроки цікавішими'],
    ['ar', 'التدريب الافتراضي للنهوض بإدارة الإيرادات العامة'],
  ])('recognises %s', (language, text) => {
    expect(detectLanguage(text)).toBe(language);
  });

  it('weighs the description together with the title', () => {
    expect(
      detectLanguage(
        'Marketing Digital',
        'Aprende a diseñar campañas y a medir sus resultados en redes sociales.',
      ),
    ).toBe('es');
  });

  it('says nothing about texts too short to tell', () => {
    expect(detectLanguage('MSDS Central', undefined)).toBeUndefined();
    expect(detectLanguage('UT Austin Video Hub', '-')).toBeUndefined();
    expect(detectLanguage(undefined, '')).toBeUndefined();
    expect(detectLanguage('2026 — 100% '.repeat(40))).toBeUndefined();
  });
});
