#!/usr/bin/env bun
/**
 * Captures the reference of the public site: every view of
 * docs/design.md's pages × states grid, at 390 and 1280 px, in French
 * (the home and the legal notice also in English), for the
 * « OnePiece.wiki, design » canvas (how to run it: docs/design.md).
 *
 * Capture a production build, never `next dev`: the dev server injects
 * scripts that move the page as it opens. Long pages are cut at
 * MAX_HEIGHT; the full height is written beside each file in meta.json.
 * The position cookie is set per view and never shared between views.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

interface View {
  readonly id: string;
  readonly path: string;
  /** Reader position in manga chapters, or none declared. */
  readonly chapter?: number;
  /** Reader who has seen everything: without a position a page stops at its entity's first appearance. */
  readonly upToDate?: boolean;
  readonly locale?: 'fr' | 'en';
  /** Open an overlay before the capture; captures the first screen only. */
  readonly open?: 'progress' | 'search' | 'menu';
  /** HTTP status the view must answer; 200 when absent. */
  readonly status?: number;
}

const VIEWS: readonly View[] = [
  { id: 'home', path: '/' },
  { id: 'home-en', path: '/', locale: 'en' },
  { id: 'home-ch50', path: '/', chapter: 50 },
  { id: 'home-ch700', path: '/', chapter: 700 },
  { id: 'progress-dialog', path: '/', open: 'progress' },
  { id: 'search-palette', path: '/', open: 'search' },
  { id: 'credits', path: '/credits' },
  { id: 'takedown', path: '/takedown' },
  { id: 'legal', path: '/legal' },
  { id: 'legal-en', path: '/legal', locale: 'en' },
  { id: 'list-character', path: '/character' },
  { id: 'list-character-ch50', path: '/character', chapter: 50 },
  { id: 'list-character-ch700', path: '/character', chapter: 700 },
  { id: 'list-devil-fruit', path: '/devil-fruit' },
  { id: 'list-devil-fruit-ch700', path: '/devil-fruit', chapter: 700 },
  { id: 'list-crew', path: '/crew' },
  { id: 'list-crew-ch700', path: '/crew', chapter: 700 },
  { id: 'list-organization-ch700', path: '/organization', chapter: 700 },
  { id: 'list-ship', path: '/ship' },
  { id: 'list-location', path: '/location' },
  { id: 'list-arc', path: '/arc' },
  { id: 'list-saga', path: '/saga' },
  { id: 'list-volume', path: '/volume' },
  { id: 'list-volume-ch700', path: '/volume', chapter: 700 },
  { id: 'list-manga-chapter', path: '/manga-chapter' },
  { id: 'list-anime-episode', path: '/anime-episode' },
  { id: 'list-weapon', path: '/weapon' },
  { id: 'character-full', path: '/character/monkey-d-luffy', upToDate: true },
  { id: 'character-first-visit', path: '/character/monkey-d-luffy' },
  { id: 'character-full-ch50', path: '/character/monkey-d-luffy', chapter: 50 },
  { id: 'character-crocodile-ch700', path: '/character/crocodile', chapter: 700 },
  { id: 'character-sabo-ch50', path: '/character/sabo', chapter: 50 },
  { id: 'character-sparse', path: '/character/bit', upToDate: true },
  { id: 'character-unplaced-ch50', path: '/character/bit', chapter: 50 },
  { id: 'character-relations', path: '/character/monkey-d-luffy/relations', upToDate: true },
  { id: 'character-appearances', path: '/character/monkey-d-luffy/appearances', upToDate: true },
  { id: 'devil-fruit', path: '/devil-fruit/gomu-gomu-no-mi', upToDate: true },
  { id: 'devil-fruit-sparse', path: '/devil-fruit/nibi-nibi-no-mi', upToDate: true },
  { id: 'crew', path: '/crew/straw-hat-pirates', upToDate: true },
  { id: 'menu', path: '/', open: 'menu' },
  { id: 'design', path: '/design' },
  { id: 'location', path: '/location/karai-bari-island', upToDate: true },
  {
    id: 'organization',
    path: '/organization/international-philanthropy-federation',
    upToDate: true,
  },
  { id: 'ship', path: '/ship/sleeping-white-horse-of-the-forest', upToDate: true },
  { id: 'weapon', path: '/weapon/royal-drum-crown-7-shot-bliking-cannon', upToDate: true },
  { id: 'chronology', path: '/chronology' },
  { id: 'chronology-anime', path: '/chronology?axis=anime' },
  { id: 'chronology-ch50', path: '/chronology', chapter: 50 },
  { id: 'arc', path: '/arc/sabaody-archipelago', upToDate: true },
  { id: 'saga', path: '/saga/whole-cake-island', upToDate: true },
  { id: 'volume', path: '/volume/1', upToDate: true },
  { id: 'manga-chapter', path: '/manga-chapter/1', upToDate: true },
  { id: 'manga-chapter-latest', path: '/manga-chapter/1202', upToDate: true },
  { id: 'anime-episode', path: '/anime-episode/1', upToDate: true },
  { id: 'event', path: '/event/battle-of-marineford', upToDate: true },
  { id: 'sbs', path: '/sbs/volume-110', upToDate: true },
  { id: 'databook-card', path: '/databook-card/0073', upToDate: true },
  { id: 'document', path: '/document/luffy-first-wanted-poster', upToDate: true },
  { id: 'streaming-platform', path: '/streaming-platform/netflix', upToDate: true },
  { id: 'search-results', path: '/search?q=luffy' },
  { id: 'search-empty-query', path: '/search?q=' },
  { id: 'search-no-result', path: '/search?q=zzqx' },
  { id: 'not-found-type', path: '/nope', status: 404 },
  { id: 'not-found-entity', path: '/character/nope', status: 404 },
];

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

/** Past this height a capture is cut: a canvas frame stays under 8000 px. */
const MAX_HEIGHT: Readonly<Record<number, number>> = { 390: 7000, 1280: 5000 };

interface Captured {
  readonly id: string;
  readonly width: number;
  readonly path: string;
  readonly status: number | null;
  readonly fullHeight: number;
  readonly height: number;
}

function isHealthy(value: unknown): value is { chapters: number; episodes: number; } {
  return typeof value === 'object' && value !== null
    && 'chapters' in value && typeof value.chapters === 'number'
    && 'episodes' in value && typeof value.episodes === 'number';
}

async function main(): Promise<void> {
  const base = process.argv[2] ?? 'http://localhost:3100';
  const out = resolve(process.argv[3] ?? 'dist/reference');
  /** Only these views, by id and separated by commas; every view when absent. */
  const only = process.argv[4]?.split(',').map((id) => id.trim());
  const unknown = only?.filter((id) => !VIEWS.some((view) => view.id === id)) ?? [];
  if (unknown.length > 0) throw new Error(`No view named ${unknown.join(', ')}`);
  mkdirSync(out, { recursive: true });
  // The last chapter and episode the data holds, where every page is open.
  const health: unknown = await (await fetch(`${base}/api/health`)).json();
  if (!isHealthy(health)) {
    throw new Error(`${base}/api/health does not give the last chapter and episode`);
  }
  const last = { manga: health.chapters, anime: health.episodes };
  const browser = await chromium.launch();
  const captured: Captured[] = [];
  const wrong: string[] = [];
  try {
    for (const viewport of VIEWPORTS) {
      for (const view of VIEWS) {
        if (only !== undefined && !only.includes(view.id)) continue;
        const context = await browser.newContext({
          viewport,
          deviceScaleFactor: 1,
        });
        const cookies: { name: string; value: string; url: string; }[] = [
          { name: 'web_locale', value: view.locale ?? 'fr', url: base },
        ];
        const position = view.upToDate === true
          ? last
          : view.chapter === undefined
          ? undefined
          : { manga: view.chapter };
        if (position !== undefined) {
          cookies.push({
            name: 'web_progress',
            value: encodeURIComponent(JSON.stringify(position)),
            url: base,
          });
        }
        await context.addCookies(cookies);
        const page = await context.newPage();
        const response = await page.goto(base + view.path, { waitUntil: 'networkidle' });
        const lost = await page.evaluate(async () => {
          await document.fonts.ready;
          // A capture takes the whole page at once: the images below the fold too.
          const loaded = await Promise.all([...document.images].map((image) => {
            image.loading = 'eager';
            image.decoding = 'sync';
            const late = new Promise<boolean>((done) => setTimeout(() => done(false), 15_000));
            return Promise.race([image.decode().then(() => true, () => false), late]);
          }));
          return loaded.filter((ok) => !ok).length;
        });
        if (lost > 0) {
          wrong.push(`${view.path} at ${viewport.width} px: ${lost} image(s) did not load`);
        }
        if (view.open === 'progress') {
          await page.locator('button.pos').click();
        } else if (view.open === 'menu') {
          await page.locator('button.railbtn').click();
        } else if (view.open === 'search') {
          await page.keyboard.press('Control+k');
          await page.keyboard.type('luf', { delay: 50 });
          await page.locator('[role=option]').first().waitFor();
        }
        await page.waitForTimeout(view.open === undefined ? 300 : 800);
        const fullHeight = await page.evaluate(() => document.documentElement.scrollHeight);
        const height = view.open === undefined
          ? Math.min(fullHeight, MAX_HEIGHT[viewport.width] ?? fullHeight)
          : viewport.height;
        await page.screenshot({
          path: `${out}/${view.id}-${viewport.width}.png`,
          clip: { x: 0, y: 0, width: viewport.width, height },
          fullPage: view.open === undefined,
        });
        captured.push({
          id: view.id,
          width: viewport.width,
          path: new URL(page.url()).pathname + new URL(page.url()).search,
          status: response?.status() ?? null,
          fullHeight,
          height,
        });
        const status = response?.status() ?? null;
        if (status !== (view.status ?? 200)) {
          wrong.push(`${view.path} at ${viewport.width} px answered ${String(status)}`);
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  // A run of a few views keeps what the folder already says of the others.
  const metaFile = `${out}/meta.json`;
  const before = only !== undefined && existsSync(metaFile)
    ? JSON.parse(readFileSync(metaFile, 'utf8')) as Captured[]
    : [];
  const kept = before.filter((old) =>
    !captured.some((shot) => shot.id === old.id && shot.width === old.width)
  );
  writeFileSync(metaFile, `${JSON.stringify([...kept, ...captured], null, 1)}\n`);
  // oxlint-disable-next-line no-console
  console.log(`${captured.length} captures in ${out}`);
  if (wrong.length > 0) {
    // A stale build, a renamed slug or an images host out of reach.
    // oxlint-disable-next-line no-console
    console.error(`Not the reference:\n${wrong.join('\n')}`);
    process.exitCode = 1;
  }
}

await main();
