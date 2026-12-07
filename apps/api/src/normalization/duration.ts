const WEEKS_PER_MONTH = 52 / 12;

// number or range ("2–6"), optional "total", unit, optional "per week" suffix; a match
// starts at the first digit of a number, or a long run of digits would backtrack quadratically
const TOKEN =
  /(?<!\d)(\d+(?:\.\d+)?)(?:\s*[–—-]\s*(\d+(?:\.\d+)?))?\s*(?:total\s+|загалом\s+)?(weeks?|wks?|тиж\p{L}*|months?|міс\p{L}*|hours?|hrs?|h|год\p{L}*|minutes?|mins?|m|хв\p{L}*)(?!\p{L})(\s*(?:\/|a|per|на)\s*(?:week|тиж\p{L}*))?/giu;

type Unit = 'week' | 'month' | 'hour' | 'minute';

function unitOf(word: string): Unit {
  if (/^(w|тиж)/.test(word)) return 'week';
  if (/^(mo|міс)/.test(word)) return 'month';
  if (/^(h|год)/.test(word)) return 'hour';
  return 'minute';
}

/**
 * Total study time in hours from the platform's wording:
 * "4 weeks, 2h/week" → 8, "Approx. 18 hours to complete" → 18,
 * "8 тижнів, 3–4 години на тиждень" → 28, "45 хвилин" → 0.75.
 * Length without a weekly effort ("6 weeks") is unknown → null.
 */
export function parseDurationHours(text: string | undefined): number | null {
  if (!text) return null;
  // decimal comma ("12,5 годин"), but not a list comma ("4 weeks, 2h")
  const normalized = text.toLowerCase().replace(/(\d),(\d)/g, '$1.$2');

  let weeks = 0;
  let perWeek = 0;
  let total = 0;
  for (const [, from, to, unitWord = '', weekly] of normalized.matchAll(
    TOKEN,
  )) {
    const value = to ? (Number(from) + Number(to)) / 2 : Number(from);
    const unit = unitOf(unitWord);
    const hours = unit === 'minute' ? value / 60 : value;
    if (unit === 'week') weeks += value;
    else if (unit === 'month') weeks += value * WEEKS_PER_MONTH;
    else if (weekly) perWeek += hours;
    else total += hours;
  }

  const result =
    total > 0 ? total : weeks > 0 && perWeek > 0 ? weeks * perWeek : 0;
  return result > 0 ? Math.round(result * 100) / 100 : null;
}
