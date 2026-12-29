/**
 * The public site on Next.js (ADR-141). It reads two things from the
 * repository at request time, both traced into every server function
 * from the monorepo's root: the SQLite artifact `dist/onepiece.db`
 * (built by `@onepiece-wiki/db-builder#build:db` before this app, see
 * `turbo.json`) and the schema files under `data/` (labels come from
 * the schemas, ADR-019).
 */
import type { NextConfig } from 'next';
import { resolve } from 'node:path';
import { SECURITY_HEADERS } from './src/lib/security-headers.ts';

const repoRoot = resolve(import.meta.dirname, '..', '..');

// Search engines stay out until launch (settled 10/12): every response,
// pages and static files alike, says noindex, nofollow, and robots.txt
// lets crawlers in so they can read it. Remove both on launch day.
const preLaunchHeaders = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];

const config: NextConfig = {
  outputFileTracingRoot: repoRoot,
  outputFileTracingIncludes: {
    '/**': [
      '../../dist/onepiece.db',
      '../../data/schemas/**/*.json',
      '../../data/universes/*/schemas/**/*.json',
    ],
  },
  transpilePackages: [
    '@onepiece-wiki/console-errors',
    '@onepiece-wiki/schema-engine',
    '@onepiece-wiki/schemas',
  ],
  poweredByHeader: false,
  typedRoutes: false,
  headers: async () => [{
    source: '/:path*',
    headers: [
      ...Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })),
      ...preLaunchHeaders,
    ],
  }],
  // Addresses of the first version of the site: old links and bookmarks
  // keep working. A permanent redirect keeps its query string (`?scope=`).
  redirects: async () => [
    { source: '/e/:type/:slug', destination: '/:type/:slug', permanent: true },
    { source: '/t/:type', destination: '/:type', permanent: true },
  ],
};

export default config;
