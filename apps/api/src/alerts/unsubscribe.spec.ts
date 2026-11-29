import {
  isUnsubscribeToken,
  unsubscribeHeaders,
  unsubscribeToken,
} from './unsubscribe.js';

const user = '0b7c6a52-3f1e-4c2a-9d0b-1e2f3a4b5c6d';
const other = '9f8e7d6c-5b4a-4321-8fed-cba987654321';

describe('one-click unsubscribe links', () => {
  it('accepts the token of its user and secret only', () => {
    const token = unsubscribeToken(user, 'secret');
    expect(isUnsubscribeToken(user, token, 'secret')).toBe(true);
    expect(isUnsubscribeToken(other, token, 'secret')).toBe(false);
    expect(isUnsubscribeToken(user, token, 'rotated')).toBe(false);
    expect(isUnsubscribeToken(user, token.slice(1), 'secret')).toBe(false);
    expect(isUnsubscribeToken(user, '', 'secret')).toBe(false);
  });

  it('gives the mail client a link to post in one click (RFC 8058)', () => {
    const headers = unsubscribeHeaders('https://site.example', user, 'secret');
    expect(headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(headers['List-Unsubscribe']).toBe(
      `<https://site.example/api/unsubscribe?u=${user}&t=${unsubscribeToken(user, 'secret')}>`,
    );
  });
});
