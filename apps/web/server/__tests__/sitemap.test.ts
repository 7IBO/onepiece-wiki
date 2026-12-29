/**
 * `robots.txt` and `sitemap.xml`. The pure parts always
 * run; the corpus part needs the build artifact, like views.test.ts.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  isEntityOpened,
  openedCount,
  rankEntries,
  renderRobots,
  renderSitemap,
  sitemapPaths,
} from '../sitemap.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');
const opening = { start: '2026-12-15', perDay: 250 };

describe('openedCount', () => {
  test('offers no entity page before the start day', () => {
    expect(openedCount(4000, new Date('2026-12-14T23:59:00Z'), opening)).toBe(0);
  });

  test('adds one step per day from the start, the start day included', () => {
    expect(openedCount(4000, new Date('2026-12-15T00:00:00Z'), opening)).toBe(250);
    expect(openedCount(4000, new Date('2026-12-17T12:00:00Z'), opening)).toBe(750);
  });

  test('never offers more than the corpus holds', () => {
    expect(openedCount(4000, new Date('2027-06-01T00:00:00Z'), opening)).toBe(4000);
  });

  test('offers nothing while the opening has no start (before launch)', () => {
    expect(openedCount(4000, new Date('2027-06-01T00:00:00Z'), { start: null, perDay: 250 })).toBe(
      0,
    );
  });
});

describe('renderers', () => {
  test('robots.txt leaves search open for its noindex and names the sitemap', () => {
    const robots = renderRobots('https://example.test', opening);
    expect(robots).not.toContain('/search');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Sitemap: https://example.test/sitemap.xml');
  });

  test('robots.txt slows the training robots and refuses the SEO tools', () => {
    const groups = renderRobots('https://example.test').trimEnd().split('\n\n');
    const groupOf = (name: string): string | undefined =>
      groups.find((group) => group.includes(`User-agent: ${name}\n`));
    expect(groupOf('*')).toBe('User-agent: *\nAllow: /\nDisallow: /api/');
    expect(groupOf('ClaudeBot')).toEndWith('Crawl-delay: 10\nDisallow: /api/');
    expect(groupOf('AhrefsBot')).toEndWith('\nDisallow: /');
    expect(groupOf('Googlebot')).toBeUndefined();
  });

  test('the sitemap escapes what XML needs escaped', () => {
    const xml = renderSitemap(['/', '/a&b'], 'https://example.test');
    expect(xml).toStartWith('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<loc>https://example.test/a&amp;b</loc>');
  });
});

describe('rankEntries', () => {
  test('ranks by type tier, then inbound edges, and drops what is not public', () => {
    const rows = [
      { type: 'anime-episode', slug: '1', inbound: 50 },
      { type: 'character', slug: 'zoro', inbound: 3 },
      { type: 'character', slug: 'luffy', inbound: 9 },
      { type: 'brand-new-type', slug: 'x', inbound: 99 },
      { type: 'streaming-platform', slug: 'netflix', inbound: 80 },
    ];
    const ranked = rankEntries(rows, (type) => type !== 'streaming-platform');
    expect(ranked.map((row) => row.slug)).toEqual(['luffy', 'zoro', '1', 'x']);
  });
});

describe.skipIf(!existsSync(DB_PATH))('sitemap paths (real artifact)', () => {
  test('home and listings before the start, each path once', async () => {
    const before = await sitemapPaths(new Date('2026-01-01T00:00:00Z'), opening);
    expect(before[0]).toBe('/');
    expect(before).toContain('/characters');
    expect(before).toContain('/chronology');
    expect(before.every((path) => path.split('/').length === 2)).toBe(true);
    expect(new Set(before).size).toBe(before.length);
  });

  test('characters open first, on their canonical segment', async () => {
    const day = await sitemapPaths(new Date('2026-12-15T08:00:00Z'), opening);
    const entities = day.filter((path) => path.split('/').length === 3);
    expect(entities.length).toBe(250);
    expect(entities).toContain('/characters/monkey-d-luffy');
    expect(entities.every((path) => path.startsWith('/characters/'))).toBe(true);
    expect(new Set(day).size).toBe(day.length);
    expect(day).not.toContain('/platforms');
  });

  test('a page is indexable exactly when the sitemap offers it', async () => {
    const day = new Date('2026-12-15T08:00:00Z');
    expect(await isEntityOpened('character', 'monkey-d-luffy', day, opening)).toBe(true);
    expect(await isEntityOpened('anime-episode', '734', day, opening)).toBe(false);
    expect(await isEntityOpened('character', 'monkey-d-luffy', new Date('2026-12-01'), opening))
      .toBe(false);
  });
});
