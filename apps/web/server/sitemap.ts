/**
 * `robots.txt` and `sitemap.xml` (docs/SEO.md, ADR-138).
 *
 * The sitemap lists the home page, every public listing and each opened
 * entity overview; sub-pages stay out (ADR-110). Entity pages open in
 * steps from a start date, a daily cap in `rankEntries` order, because
 * a site that pushes thousands of new pages at once loses its ranking
 * (the Koleko lesson in ADR-138). A page not yet opened is out of the
 * sitemap and answers `noindex, follow`; both follow the date.
 */
import { SITE_ORIGIN } from '../src/lib/seo';
import { getCatalogue } from './catalogue';
import * as db from './db';

/**
 * The opening schedule. Changing either value is an SEO change: it is
 * logged in the Journal of docs/SEO.md, one variable per release.
 */
export const SITEMAP_OPENING: SitemapOpening = {
  /**
   * First day entity pages are offered, UTC, `YYYY-MM-DD`. `null` until
   * launch: the whole site answers `noindex` (docs/DEPLOYMENT.md § 5),
   * so no sitemap is served and robots.txt names none.
   */
  start: null,
  /** Entity pages added per day from `start`. */
  perDay: 250,
};

type SitemapOpening = { readonly start: string | null; readonly perDay: number; };

/** Whether the sitemap is served at all (false until launch). */
export function isSitemapOpen(opening: SitemapOpening = SITEMAP_OPENING): boolean {
  return opening.start !== null;
}

const DAY_MS = 86_400_000;

/** How many entity pages the sitemap offers on `today`. */
export function openedCount(
  total: number,
  today: Date,
  opening: SitemapOpening = SITEMAP_OPENING,
): number {
  if (opening.start === null) return 0;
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

/** AI training robots: welcome, slowly. */
const TRAINING_ROBOTS = [
  'ClaudeBot',
  'GPTBot',
  'CCBot',
  'Amazonbot',
  'meta-externalagent',
  'FacebookBot',
  'cohere-ai',
];

/** SEO tools, Chinese engines and AI, scrapers: refused. */
const REFUSED_ROBOTS = [
  'AhrefsBot',
  'AhrefsSiteAudit',
  'SemrushBot',
  'SiteAuditBot',
  'MJ12bot',
  'DotBot',
  'BLEXBot',
  'DataForSeoBot',
  'serpstatbot',
  'Barkrowler',
  'SeekportBot',
  'Screaming Frog SEO Spider',
  'Bytespider',
  'PetalBot',
  'Baiduspider',
  'Sogou web spider',
  'YisouSpider',
  '360Spider',
  'ChatGLM-Spider',
  'Diffbot',
  'omgili',
  'Timpibot',
  'ImagesiftBot',
];

const CLOSED_PATHS = ['Disallow: /api/'];

/**
 * Closed to robots: the data routes the pages call (`/api/`). The
 * search results stay open so robots read their `noindex`; the legacy
 * `/e/` and `/t/` prefixes stay open so robots follow their redirect.
 * A robot named in a group ignores `*`, so the training group repeats
 * the closed paths.
 */
export function renderRobots(
  origin: string = SITE_ORIGIN,
  opening: SitemapOpening = SITEMAP_OPENING,
): string {
  const agents = (names: readonly string[]): string[] => names.map((name) => `User-agent: ${name}`);
  const lines = [
    'User-agent: *',
    'Allow: /',
    ...CLOSED_PATHS,
    '',
    ...agents(TRAINING_ROBOTS),
    'Crawl-delay: 10',
    ...CLOSED_PATHS,
    '',
    ...agents(REFUSED_ROBOTS),
    'Disallow: /',
    '',
  ];
  if (isSitemapOpen(opening)) lines.push(`Sitemap: ${origin}/sitemap.xml`, '');
  return lines.join('\n');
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
  opening: SitemapOpening = SITEMAP_OPENING,
): Promise<boolean> {
  const entries = await rankedEntries();
  const count = openedCount(entries.length, today, opening);
  for (let i = 0; i < count; i += 1) {
    const entry = entries[i];
    if (entry !== undefined && entry.type === type && entry.slug === slug) return true;
  }
  return false;
}

/** Every path the sitemap lists on `today`, home first. */
export async function sitemapPaths(
  today: Date = new Date(),
  opening: SitemapOpening = SITEMAP_OPENING,
): Promise<readonly string[]> {
  const cat = await getCatalogue();
  const segmentOf = (type: string): string => cat.entityTypes.get(type)?.url_segment ?? type;
  const listings = db.listTypeCounts()
    .filter((row) => row.count > 0 && cat.entityTypes.get(row.type)?.public_listing !== false)
    .map((row) => `/${segmentOf(row.type)}`);
  const entries = await rankedEntries();
  const opened = entries.slice(0, openedCount(entries.length, today, opening));
  return [
    '/',
    '/chronology',
    ...listings,
    ...opened.map((row) => `/${segmentOf(row.type)}/${row.slug}`),
  ];
}
