import { coursesCount } from './plural.js';

it.each([
  [1, '1 курс'],
  [3, '3 курси'],
  [5, '5 курсів'],
  [11, '11 курсів'],
  [21, '21 курс'],
  [24, '24 курси'],
  [112, '112 курсів'],
])('coursesCount(%i) → %s', (n, text) => {
  expect(coursesCount(n)).toBe(text);
});
