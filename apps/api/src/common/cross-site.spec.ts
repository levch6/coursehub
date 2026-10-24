import { isCrossSiteRequest } from './cross-site.js';

const APP = 'https://coursehub.example.com';

describe('isCrossSiteRequest', () => {
  it('lets reads through from anywhere', () => {
    expect(
      isCrossSiteRequest('GET', { 'sec-fetch-site': 'cross-site' }, APP),
    ).toBe(false);
  });

  it.each([
    [{ 'sec-fetch-site': 'same-origin' }, false],
    [{ 'sec-fetch-site': 'none' }, false],
    [{ 'sec-fetch-site': 'cross-site' }, true],
    // a sibling subdomain is not this app
    [{ 'sec-fetch-site': 'same-site' }, true],
    [{ origin: APP }, false],
    [{ origin: 'https://evil.example' }, true],
    // the web server's own call (proxy.ts) or curl: no browser headers
    [{}, false],
  ])('POST with %o → cross-site: %s', (headers, expected) => {
    expect(isCrossSiteRequest('POST', headers, APP)).toBe(expected);
  });

  it('trusts Sec-Fetch-Site over Origin', () => {
    expect(
      isCrossSiteRequest(
        'DELETE',
        { 'sec-fetch-site': 'same-origin', origin: 'https://evil.example' },
        APP,
      ),
    ).toBe(false);
  });
});
