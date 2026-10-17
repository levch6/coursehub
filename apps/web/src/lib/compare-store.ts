import { COMPARE_LIMIT } from '@coursehub/contracts';

/** Courses picked for comparison: kept in the browser, no account needed. */
const KEY = 'coursehub:compare';
const EVENT = 'coursehub:compare';

let cached: { raw: string | null; ids: number[] } = { raw: null, ids: [] };

export function getCompareIds(): number[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // storage blocked (private mode): comparison lives for this page only
  }
  if (raw !== cached.raw) {
    const parsed = (() => {
      try {
        return JSON.parse(raw ?? '[]') as unknown;
      } catch {
        return [];
      }
    })();
    cached = {
      raw,
      ids: Array.isArray(parsed)
        ? parsed
            .filter((id): id is number => Number.isInteger(id))
            .slice(0, COMPARE_LIMIT)
        : [],
    };
  }
  return cached.ids;
}

const NONE: number[] = [];
/** Stable reference: React compares snapshots by identity. */
export const getServerCompareIds = (): number[] => NONE;

export function setCompareIds(ids: number[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.slice(0, COMPARE_LIMIT)));
  } catch {
    // ignore: see getCompareIds
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeCompare(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}
