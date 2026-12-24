import { expect, it } from 'vitest';

it('fails on purpose, to see that the summary job turns red', () => {
  expect('green').toBe('red');
});
