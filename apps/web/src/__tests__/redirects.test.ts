/**
 * The old addresses (`/e/<type>/<slug>`, `/t/<type>`) answer a permanent
 * redirect to the canonical `/<type>[/<slug>]`; Next passes the query
 * string (`?scope=`) through on its own.
 */
import { describe, expect, test } from 'bun:test';
import config from '../../next.config';

describe('legacy addresses', () => {
  test('redirect permanently to the canonical paths', async () => {
    const rules = await config.redirects?.();
    expect(rules).toContainEqual({
      source: '/e/:type/:slug',
      destination: '/:type/:slug',
      permanent: true,
    });
    expect(rules).toContainEqual({ source: '/t/:type', destination: '/:type', permanent: true });
  });
});
