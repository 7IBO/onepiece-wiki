/** The headers both applications send on every response. */
import { describe, expect, test } from 'bun:test';
import { SECURITY_HEADERS as DASHBOARD } from '../../../../dashboard/server/security-headers.ts';
import config from '../../../next.config.ts';
import { SECURITY_HEADERS } from '../security-headers.ts';

const DASHBOARD_CONFIG = new URL('../../../../dashboard/vite.config.ts', import.meta.url);

describe('security headers', () => {
  test('every response of the site carries them, and stays out of search engines', async () => {
    const rules = await config.headers?.() ?? [];
    expect(rules.map((rule) => rule.source)).toEqual(['/:path*']);
    const sent = Object.fromEntries(
      (rules[0]?.headers ?? []).map(({ key, value }) => [key, value]),
    );
    expect(sent).toEqual({
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    });
  });

  test('the dashboard sends the same list', async () => {
    expect(DASHBOARD).toEqual(SECURITY_HEADERS);
    const rule = await Bun.file(DASHBOARD_CONFIG).text();
    expect(rule).toContain("'/**': { headers: { ...SECURITY_HEADERS, ...preLaunchHeaders } }");
  });
});
