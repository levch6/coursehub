import type { NextConfig } from 'next';
import { COVER_SOURCES } from './src/lib/covers';

const apiUrl = process.env.API_URL ?? 'http://localhost:4000';
const isDev = process.env.NODE_ENV === 'development';

/**
 * Pages may load scripts, styles, images, fonts and data from the site itself
 * only, may not be framed, and may not post forms or set a <base> elsewhere.
 * Inline scripts stay allowed: Next.js streams its data in inline scripts, and
 * a nonce would make every page render per request (the guide: Partial
 * Prerendering is incompatible with nonces). Course covers come through our
 * image optimizer, so img-src needs no platform. The API sets its own policy.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  // a self-contained server for the Docker image
  output: 'standalone',
  // no "X-Powered-By: Next.js" telling the stack to anyone who asks
  poweredByHeader: false,
  // Caddy compresses every answer: doing it here took a fifth of this server's time
  compress: false,
  // per cache: catalog answers ('use cache' in lib/api.ts) and prerendered pages. Both live
  // in the container's memory next to the covers below
  cacheMaxMemorySize: 32 * 1024 * 1024,
  // the public address, fixed at build time (see src/lib/site.ts)
  env: { SITE_URL: process.env.SITE_URL ?? '' },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // course covers are fetched from the platforms' CDNs, resized and served as WebP by
  // our server; the cache is on a tmpfs of 160 MB in the container's memory
  // (compose.prod.yaml), the least recently used covers go first past this size
  images: {
    remotePatterns: COVER_SOURCES.map((source) => new URL(source)),
    minimumCacheTTL: 7 * 24 * 60 * 60,
    maximumDiskCacheSize: 120_000_000,
  },
  // the browser calls the API on the same origin (search suggestions); in production
  // the reverse proxy routes /api to the API before it reaches Next.js
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/((?!api/).*)',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
        ],
      },
    ];
  },
};

export default nextConfig;
