/**
 * `robots.txt` and `sitemap.xml` (THI-2477). The pure parts always
 * run; the corpus part needs the build artifact, like views.test.ts.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { openedCount, renderRobots, renderSitemap, sitemapPaths } from '../sitemap.ts';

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
});

describe('renderers', () => {
  test('robots.txt closes search and names the sitemap', () => {
    const robots = renderRobots('https://example.test');
    expect(robots).toContain('Disallow: /search\n');
    expect(robots).toContain('Sitemap: https://example.test/sitemap.xml');
  });

  test('the sitemap escapes what XML needs escaped', () => {
    const xml = renderSitemap(['/', '/a&b'], 'https://example.test');
    expect(xml).toStartWith('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<loc>https://example.test/a&amp;b</loc>');
  });
});

describe.skipIf(!existsSync(DB_PATH))('sitemap paths (real artifact)', () => {
  test('home and listings before the start, each path once', async () => {
    const before = await sitemapPaths(new Date('2026-01-01T00:00:00Z'));
    expect(before[0]).toBe('/');
    expect(before).toContain('/characters');
    expect(before.every((path) => path.split('/').length === 2)).toBe(true);
    expect(new Set(before).size).toBe(before.length);
  });

  test('the most linked-to entities open first, on their canonical segment', async () => {
    const day = await sitemapPaths(new Date('2026-12-15T08:00:00Z'));
    const entities = day.filter((path) => path.split('/').length === 3);
    expect(entities.length).toBe(250);
    expect(entities).toContain('/characters/monkey-d-luffy');
    expect(new Set(day).size).toBe(day.length);
  });
});
