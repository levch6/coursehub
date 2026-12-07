const LANGUAGES: Record<string, string> = {
  english: 'en',
  англійська: 'en',
  ukrainian: 'uk',
  українська: 'uk',
  ua: 'uk',
  ukr: 'uk',
  spanish: 'es',
  іспанська: 'es',
  german: 'de',
  німецька: 'de',
  french: 'fr',
  французька: 'fr',
  polish: 'pl',
  польська: 'pl',
  russian: 'ru',
  російська: 'ru',
};

/** "English", "Українська", "en-US", "English (US)" → ISO 639-1; unknown → null. */
export function normalizeLanguage(raw: string | undefined): string | null {
  if (!raw) return null;
  const key =
    raw
      .trim()
      .toLowerCase()
      .split(/[\s(,;/]/)[0] ?? '';
  const named = LANGUAGES[key];
  if (named) return named;
  const code = key.split(/[-_]/)[0] ?? '';
  return /^[a-z]{2}$/.test(code) ? code : null;
}
