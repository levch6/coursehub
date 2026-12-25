import { mailboxOf } from './attempt-counter.js';

describe('mailboxOf', () => {
  it.each([
    ['olena@example.com', 'olena@example.com'],
    ['olena+1@example.com', 'olena@example.com'],
    ['olena+a+b@example.com', 'olena@example.com'],
    // dots matter everywhere but at Gmail
    ['o.lena@example.com', 'o.lena@example.com'],
    ['o.le.na+shop@gmail.com', 'olena@gmail.com'],
    ['olena@googlemail.com', 'olena@gmail.com'],
  ])('%s arrives at %s', (email, mailbox) => {
    expect(mailboxOf(email)).toBe(mailbox);
  });
});
