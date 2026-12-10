/**
 * The CDN shares the cookie-less home page and nothing else
 * (ADR-135). The failure this guards against is a spoiler:
 * a shared copy of a page rendered for one reader served to another.
 */
import { describe, expect, test } from 'bun:test';
import {
  documentCacheHeaders,
  PRIVATE_CACHE_CONTROL,
  SHARED_CACHE_CONTROL,
  SHARED_VARY,
} from '../cache-policy';

const home = { method: 'GET', pathname: '/', hasCookie: false, status: 200 } as const;

describe('documentCacheHeaders', () => {
  test('the cookie-less home page is shared by the CDN, keyed on language', () => {
    expect(documentCacheHeaders(home)).toEqual({
      'Cache-Control': SHARED_CACHE_CONTROL,
      Vary: SHARED_VARY,
    });
  });

  test('the shared copy never sits in the browser', () => {
    expect(SHARED_CACHE_CONTROL).toContain('max-age=0');
    expect(SHARED_CACHE_CONTROL).toContain('s-maxage=');
  });

  test('a home page rendered from a cookie stays private', () => {
    expect(documentCacheHeaders({ ...home, hasCookie: true })).toEqual({
      'Cache-Control': PRIVATE_CACHE_CONTROL,
    });
  });

  test('the shared copy never varies on Cookie, which Vercel refuses to cache', () => {
    expect(SHARED_VARY.toLowerCase()).not.toContain('cookie');
  });

  test('HEAD follows GET', () => {
    expect(documentCacheHeaders({ ...home, method: 'HEAD' })?.['Cache-Control']).toBe(
      SHARED_CACHE_CONTROL,
    );
  });

  test('an entity page is never shared: without a cookie it is the unfiltered one', () => {
    expect(documentCacheHeaders({ ...home, pathname: '/character/monkey-d-luffy' })).toBeNull();
  });

  test('errors and non-GET requests are left alone', () => {
    expect(documentCacheHeaders({ ...home, status: 404 })).toBeNull();
    expect(documentCacheHeaders({ ...home, status: 500 })).toBeNull();
    expect(documentCacheHeaders({ ...home, method: 'POST' })).toBeNull();
  });
});
