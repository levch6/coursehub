import { describe, expect, it } from 'vitest';
import { missingCourse } from './proxy';

const answer = (status: number) => () =>
  Promise.resolve(new Response(null, { status }));
const never = () => {
  throw new Error('the API is not asked');
};

describe('missingCourse', () => {
  it('asks the API about a course page and believes its 404', async () => {
    const asked: number[] = [];
    const ask = (id: number) => {
      asked.push(id);
      return answer(404)();
    };
    expect(await missingCourse('/courses/999999', ask)).toBe(true);
    expect(await missingCourse('/courses/42', answer(200))).toBe(false);
    expect(asked).toEqual([999999]);
  });

  it('answers an id that cannot be a course without asking', async () => {
    for (const id of [
      'abc',
      '0',
      '007',
      '-1',
      '1.5',
      '2147483648',
      '99999999999',
    ])
      expect(await missingCourse(`/courses/${id}`, never)).toBe(true);
    expect(await missingCourse('/courses/2147483647', answer(200))).toBe(false);
  });

  it('renders the page as usual when the API fails or does not answer', async () => {
    expect(await missingCourse('/courses/42', answer(500))).toBe(false);
    expect(
      await missingCourse('/courses/42', () => Promise.resolve(null)),
    ).toBe(false);
  });

  it('leaves every other page alone', async () => {
    for (const rest of [
      '',
      '/',
      '/courses',
      '/courses/',
      '/courses/42/x',
      '/wishlist',
      '/admin/courses/abc',
    ])
      expect(await missingCourse(rest, never)).toBe(false);
  });
});
