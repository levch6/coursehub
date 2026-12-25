import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { isInternalUrl, publicFetch } from './public-address.js';

describe('isInternalUrl', () => {
  it.each([
    'http://169.254.169.254/computeMetadata/v1/',
    'http://10.186.0.2:6379/',
    'http://127.0.0.1/',
    'http://172.31.255.255/',
    'http://192.168.1.1/',
    'http://100.100.0.1/',
    'http://0.0.0.0/',
    // other spellings of the same addresses
    'http://2130706433/',
    'http://0x7f.1/',
    'http://[::1]/',
    'http://[::ffff:169.254.169.254]/',
    'http://[fd20:ce::254]/',
    'http://[fe80::1]/',
  ])('refuses %s', (url) => {
    expect(isInternalUrl(new URL(url))).toBe(true);
  });

  it.each([
    'https://www.edx.org/',
    'https://8.8.8.8/',
    'https://172.32.0.1/',
    'https://[2606:4700::1111]/',
  ])('lets %s through', (url) => {
    expect(isInternalUrl(new URL(url))).toBe(false);
  });
});

describe('publicFetch', () => {
  it('does not connect to a name that leads inside', async () => {
    let asked = 0;
    const server = createServer((_req, res) => {
      asked++;
      res.end('internal');
    });
    server.listen(0, 'localhost');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    try {
      const error = await publicFetch(`http://localhost:${port}/`).catch(
        (e: unknown) => e,
      );
      expect(String((error as Error).cause)).toContain(
        'localhost leads to an internal address',
      );
      expect(asked).toBe(0);
    } finally {
      server.close();
    }
  });
});
