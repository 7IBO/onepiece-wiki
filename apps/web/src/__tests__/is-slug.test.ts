import { describe, expect, test } from 'bun:test';
import { isSlug } from '../lib/slug';

describe('isSlug', () => {
  test('accepts a type or an entity slug', () => {
    expect(isSlug('character')).toBe(true);
    expect(isSlug('monkey-d-luffy')).toBe(true);
    expect(isSlug('chapter-1044')).toBe(true);
  });

  test('rejects file names, so they read as a 404 and not a 500', () => {
    expect(isSlug('sitemap.xml')).toBe(false);
    expect(isSlug('robots.txt')).toBe(false);
    expect(isSlug('Luffy')).toBe(false);
    expect(isSlug('-luffy')).toBe(false);
    expect(isSlug('')).toBe(false);
  });
});
