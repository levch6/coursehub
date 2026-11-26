import { describe, expect, it } from 'vitest';
import { apiErrorInEnglish } from './api-errors';

describe('apiErrorInEnglish', () => {
  it('translates fixed and templated API messages, keeps unknown ones', () => {
    expect(apiErrorInEnglish('Невірний email або пароль')).toBe(
      'Wrong email or password',
    );
    expect(apiErrorInEnglish('Поле «email» обовʼязкове')).toBe(
      'The field “email” is required',
    );
    expect(apiErrorInEnglish('Курс 12 не знайдено')).toBe(
      'Course 12 not found',
    );
    expect(apiErrorInEnglish('Something new')).toBe('Something new');
  });
});
