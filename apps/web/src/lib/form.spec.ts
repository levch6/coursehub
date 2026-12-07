import { describe, expect, it } from 'vitest';
import { formText } from './form';

describe('formText', () => {
  it('reads a text field, and gives an empty string for an absent one or a file', () => {
    const form = new FormData();
    form.set('name', 'Ada');
    form.set('photo', new Blob(['x']), 'photo.png');
    expect(formText(form, 'name')).toBe('Ada');
    expect(formText(form, 'missing')).toBe('');
    expect(formText(form, 'photo')).toBe('');
  });
});
