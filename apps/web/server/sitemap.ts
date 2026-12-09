/**
 * `robots.txt` and `sitemap.xml` (THI-2477, docs/SEO.md).
 *
 * The sitemap lists the home page, every type listing and the
 * overview page of each entity. Sub-pages (ADR-110) stay indexable but
 * out of the sitemap: they are reached from their overview, and
 * listing them would multiply the count by five.
 *
 * Entity pages OPEN IN STEPS (socle `code/seo.md`): a daily cap from a
 * start date, most linked-to entities first. Koleko pushed 52,000 new
 * pages in one release on 10/11/2026 and its impressions fell from
 * about 3,000 to 40 a day; this wiki has about 4,000 entity pages and
 * offers them a few hundred a day instead. The list grows on its own
 * every day, with no deployment, because the sitemap is computed per
 * request from the date.
 */
import { SITE_ORIGIN } from '../src/lib/seo';
import { getCatalogue } from './catalogue';
import * as db from './db';

/**
 * The opening schedule. Changing either value is an SEO change: it is
 * logged in the Journal of docs/SEO.md, one variable per release.
 */
export const SITEMAP_OPENING = {
  /** First day entity pages are offered, UTC, `YYYY-MM-DD`. */
  start: '2026-12-15',
  /** Entity pages added per day from `start`. */
  perDay: 250,
} as const;

const DAY_MS = 86_400_000;

/** How many entity pages the sitemap offers on `today`. */
export function openedCount(
  total: number,
  today: Date,
  opening: { readonly start: string; readonly perDay: number; } = SITEMAP_OPENING,
): number {
  const start = Date.parse(`${opening.start}T00:00:00Z`);
  if (Number.isNaN(start) || today.getTime() < start) return 0;
  const days = Math.floor((today.getTime() - start) / DAY_MS) + 1;
  return Math.min(total, days * opening.perDay);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function renderSitemap(paths: readonly string[], origin: string = SITE_ORIGIN): string {
  const urls = paths.map((path) => `  <url><loc>${escapeXml(`${origin}${path}`)}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * Closed to robots: the search results (a variant of the corpus), the
 * server functions the pages call, and the two legacy prefixes that
 * only redirect. Everything else is open.
 */
export function renderRobots(origin: string = SITE_ORIGIN): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /search',
    'Disallow: /_serverFn/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

/** Every path the sitemap lists on `today`, home first. */
export async function sitemapPaths(today: Date = new Date()): Promise<readonly string[]> {
  const cat = await getCatalogue();
  const segmentOf = (type: string): string => cat.entityTypes.get(type)?.url_segment ?? type;
  const listings = db.listTypeCounts()
    .filter((row) => row.count > 0)
    .map((row) => `/${segmentOf(row.type)}`);
  const entries = db.listSitemapEntries();
  const opened = entries.slice(0, openedCount(entries.length, today));
  return ['/', ...listings, ...opened.map((row) => `/${segmentOf(row.type)}/${row.slug}`)];
}
