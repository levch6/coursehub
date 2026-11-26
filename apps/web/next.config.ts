import type { NextConfig } from 'next';
import { COVER_SOURCES } from './src/lib/covers';

const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  // a self-contained server for the Docker image
  output: 'standalone',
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
};

export default nextConfig;
