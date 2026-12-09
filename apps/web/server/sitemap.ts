/**
 * `robots.txt` and `sitemap.xml` (docs/SEO.md).
 *
 * The sitemap lists the home page, every public type listing and the
 * overview page of each opened entity. Sub-pages (ADR-110) are
 * `noindex, follow` and out of the sitemap for now: they repeat their
 * overview's facts.
 *
 * Entity pages OPEN IN STEPS (socle `code/seo.md`): a daily cap from a
 * start date, in `rankEntries` order. Koleko pushed 52,000 new pages in
 * one release on 10/11/2026 and its impressions fell from about 3,000
 * to 40 a day from 12/11; this wiki has about 4,000 entity pages and
 * opens them a few hundred a day instead. A page not yet opened is
 * left out of the sitemap AND answers `noindex, follow`. The set grows
 * every day with no deployment, because both are computed from the
 * date.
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
 * Closed to robots: the server functions the pages call. The search
 * results stay open so robots read their `noindex`; the legacy `/e/`
 * and `/t/` prefixes stay open so robots follow their 301.
 */
export function renderRobots(origin: string = SITE_ORIGIN): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /_serverFn/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

/**
 * Which types are offered first (ADR-091 presentation binding: the
 * pages a searcher looks for before the pages that list them). A type
 * absent from this list still opens, after all of these, so a new type
 * needs no code change.
 */
const TYPE_TIERS: readonly string[] = [
  'character',
  'devil-fruit',
  'crew',
  'organization',
  'arc',
  'saga',
  'location',
  'ship',
  'weapon',
  'manga-chapter',
  'volume',
  'anime-episode',
  'sbs',
];

function tierOf(type: string): number {
  const index = TYPE_TIERS.indexOf(type);
  return index === -1 ? TYPE_TIERS.length : index;
}

/**
 * Every public entity in opening order: by type tier, then by the
 * number of authored edges pointing at it, then by id. A data import
 * that adds edges can swap two pages of the same type around the day's
 * boundary; that churn stays inside one type and is accepted.
 */
export function rankEntries(
  rows: readonly db.SitemapEntryRow[],
  isPublic: (type: string) => boolean,
): readonly db.SitemapEntryRow[] {
  return rows
    .filter((row) => isPublic(row.type))
    .toSorted((a, b) =>
      tierOf(a.type) - tierOf(b.type)
      || b.inbound - a.inbound
      || `${a.type}:${a.slug}`.localeCompare(`${b.type}:${b.slug}`)
    );
}

let ranked: Promise<readonly db.SitemapEntryRow[]> | null = null;

/** The ranking is fixed for the life of a deployment: the corpus is read-only. */
function rankedEntries(): Promise<readonly db.SitemapEntryRow[]> {
  ranked ??= getCatalogue().then((cat) =>
    rankEntries(
      db.listSitemapEntries(),
      (type) => cat.entityTypes.get(type)?.public_listing !== false,
    )
  );
  return ranked;
}

/**
 * Whether an entity page is open to search engines on `today`. A page
 * not yet opened answers `noindex, follow`, so the cap holds for pages
 * a robot reaches by a link, not only for the sitemap.
 */
export async function isEntityOpened(
  type: string,
  slug: string,
  today: Date = new Date(),
): Promise<boolean> {
  const entries = await rankedEntries();
  const count = openedCount(entries.length, today);
  for (let i = 0; i < count; i += 1) {
    const entry = entries[i];
    if (entry !== undefined && entry.type === type && entry.slug === slug) return true;
  }
  return false;
}

/** Every path the sitemap lists on `today`, home first. */
export async function sitemapPaths(today: Date = new Date()): Promise<readonly string[]> {
  const cat = await getCatalogue();
  const segmentOf = (type: string): string => cat.entityTypes.get(type)?.url_segment ?? type;
  const listings = db.listTypeCounts()
    .filter((row) => row.count > 0 && cat.entityTypes.get(row.type)?.public_listing !== false)
    .map((row) => `/${segmentOf(row.type)}`);
  const entries = await rankedEntries();
  const opened = entries.slice(0, openedCount(entries.length, today));
  return ['/', ...listings, ...opened.map((row) => `/${segmentOf(row.type)}/${row.slug}`)];
}
