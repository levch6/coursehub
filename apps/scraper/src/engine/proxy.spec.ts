import { once } from 'node:events';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { proxiedFetch, proxyAlive, proxyVariable } from './proxy.js';

describe('proxiedFetch', () => {
  it('names the variable of a platform', () => {
    expect(proxyVariable('prometheus')).toBe('SCRAPER_PROXY_PROMETHEUS');
    expect(proxyVariable('diia-osvita')).toBe('SCRAPER_PROXY_DIIA_OSVITA');
  });

  it('sends plain HTTP requests through the proxy with the credentials in a header', async () => {
    // a local stand-in for the proxy: an HTTP proxy gets the absolute URL
    let seen: { url?: string; headers?: IncomingHttpHeaders } = {};
    const proxy = createServer((req, res) => {
      seen = { url: req.url, headers: req.headers };
      res.end('through the proxy');
    });
    proxy.listen(0, '127.0.0.1');
    await once(proxy, 'listening');
    const { port } = proxy.address() as AddressInfo;
    try {
      const fetchVia = proxiedFetch(`http://user:p%40ss@127.0.0.1:${port}`);
      const response = await fetchVia('http://example.org/courses?page=2');

      expect(await response.text()).toBe('through the proxy');
      expect(seen.url).toBe('http://example.org/courses?page=2');
      expect(seen.headers?.['proxy-authorization']).toBe(
        `Basic ${Buffer.from('user:p@ss').toString('base64')}`,
      );
    } finally {
      proxy.close();
    }
  });

  it('tunnels HTTPS with CONNECT and keeps the password out of errors', async () => {
    let seen: { url?: string; auth?: string } = {};
    const proxy = createServer();
    proxy.on('connect', (req, socket) => {
      seen = { url: req.url, auth: req.headers['proxy-authorization'] };
      socket.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
    });
    proxy.listen(0, '127.0.0.1');
    await once(proxy, 'listening');
    const { port } = proxy.address() as AddressInfo;
    try {
      const fetchVia = proxiedFetch(`http://user:s3cret@127.0.0.1:${port}`);
      const error = await fetchVia('https://example.org/').catch(
        (e: unknown) => e,
      );

      expect(error).toBeInstanceOf(Error);
      expect(seen.url).toBe('example.org:443');
      expect(seen.auth).toBe(
        `Basic ${Buffer.from('user:s3cret').toString('base64')}`,
      );
      const text = JSON.stringify(error, Object.getOwnPropertyNames(error));
      const cause = (error as Error).cause;
      expect(`${text} ${String(cause)}`).not.toContain('s3cret');
    } finally {
      proxy.close();
    }
  });

  it('tells a working proxy from a dead one', async () => {
    const proxy = createServer((_req, res) => {
      res.statusCode = 404; // the site's answer still proves the tunnel
      res.end();
    });
    proxy.listen(0, '127.0.0.1');
    await once(proxy, 'listening');
    const { port } = proxy.address() as AddressInfo;
    const options = { timeoutMs: 2000, retryMs: 10 };
    try {
      expect(
        await proxyAlive(
          `http://127.0.0.1:${port}`,
          'http://example.org/robots.txt',
          'test',
          options,
        ),
      ).toBe(true);
    } finally {
      proxy.close();
    }
    await once(proxy, 'close');
    expect(
      await proxyAlive(
        `http://127.0.0.1:${port}`,
        'http://example.org/robots.txt',
        'test',
        options,
      ),
    ).toBe(false);
  });
});
