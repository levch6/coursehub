const normalize = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * The same course published on several platforms: an exact match of the
 * normalized title and instructors. Without instructors there is no key:
 * a title alone ("Introduction to Python") is too common to be sure.
 */
export function dedupKey(title: string, instructors: string[]): string | null {
  const people = instructors
    .map(normalize)
    .filter(Boolean)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); // code units, never the locale
  if (people.length === 0) return null;
  return `${normalize(title)}|${people.join(',')}`;
}
