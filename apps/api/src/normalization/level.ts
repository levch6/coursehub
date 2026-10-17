import type { CourseLevel } from '@coursehub/contracts';

/** Checked in order: "All Levels" must win over a level word inside it. */
const SYNONYMS: Array<[CourseLevel, RegExp]> = [
  ['mixed', /all levels|mixed|для всіх|усі рівні|будь-як/i],
  ['beginner', /beginner|entry|introductory|novice|початк|базов|новач/i],
  ['intermediate', /intermediate|середн/i],
  ['advanced', /advanced|expert|просунут|поглиблен|експерт/i],
];

/** "Beginner Level", "Entry Level", "Introductory", "Початковий"… → enum; unknown → null. */
export function normalizeLevel(raw: string | undefined): CourseLevel | null {
  if (!raw) return null;
  return SYNONYMS.find(([, pattern]) => pattern.test(raw))?.[0] ?? null;
}
