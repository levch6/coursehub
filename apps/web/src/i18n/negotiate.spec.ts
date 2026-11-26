import { describe, expect, it } from 'vitest';
import { chooseLocale, prefersUkrainian, visitorCountry } from './negotiate';

describe('chooseLocale', () => {
  const visitor = {
    chosen: undefined,
    country: null,
    acceptLanguage: null,
  };

  it('follows the country of the IP address', () => {
    expect(chooseLocale({ ...visitor, country: 'UA' })).toBe('uk');
    expect(chooseLocale({ ...visitor, country: 'PL' })).toBe('en');
    expect(chooseLocale({ ...visitor, country: 'US' })).toBe('en');
  });

  it('puts the country above the browser languages', () => {
    expect(
      chooseLocale({ ...visitor, country: 'AT', acceptLanguage: 'uk,en' }),
    ).toBe('en');
    expect(
      chooseLocale({ ...visitor, country: 'UA', acceptLanguage: 'en-US' }),
    ).toBe('uk');
  });

  it('puts a language picked with the switch above the country', () => {
    expect(chooseLocale({ ...visitor, chosen: 'en', country: 'UA' })).toBe(
      'en',
    );
    expect(chooseLocale({ ...visitor, chosen: 'uk', country: 'DE' })).toBe(
      'uk',
    );
    expect(chooseLocale({ ...visitor, chosen: 'ua', country: 'DE' })).toBe(
      'en',
    );
  });

  it('asks the browser only when the country is unknown, English by default', () => {
    expect(chooseLocale({ ...visitor, acceptLanguage: 'uk-UA,uk;q=0.9' })).toBe(
      'uk',
    );
    expect(chooseLocale({ ...visitor, acceptLanguage: 'de-DE,de' })).toBe('en');
    expect(chooseLocale(visitor)).toBe('en');
  });
});

describe('prefersUkrainian', () => {
  it('reads the first choice among Ukrainian, Russian and English', () => {
    expect(prefersUkrainian('ru-RU,ru;q=0.9,en;q=0.8')).toBe(true);
    expect(prefersUkrainian('en-US,en;q=0.9,uk;q=0.8')).toBe(false);
    expect(prefersUkrainian('de;q=1,uk;q=0.5,en;q=0.7')).toBe(false);
    expect(prefersUkrainian('')).toBe(false);
  });
});

describe('visitorCountry', () => {
  const db: Record<string, string> = { '93.0.0.1': 'UA', '8.8.8.8': 'US' };
  const countryOf = (ip: string) => db[ip] ?? null;

  it('takes the rightmost address with a country, past private hops', () => {
    expect(visitorCountry('93.0.0.1', countryOf)).toBe('UA');
    expect(visitorCountry('93.0.0.1, 172.18.0.5', countryOf)).toBe('UA');
    expect(visitorCountry('8.8.8.8, 93.0.0.1', countryOf)).toBe('UA');
  });

  it('answers null without a known address', () => {
    expect(visitorCountry(null, countryOf)).toBeNull();
    expect(visitorCountry('127.0.0.1', countryOf)).toBeNull();
  });
});
