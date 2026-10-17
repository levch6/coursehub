/** Ukrainian plural form: 1 курс, 3 курси, 5 курсів. */
export function pluralUk(
  n: number,
  one: string,
  few: string,
  many: string,
): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export const coursesCount = (n: number) =>
  `${n} ${pluralUk(n, 'курс', 'курси', 'курсів')}`;
