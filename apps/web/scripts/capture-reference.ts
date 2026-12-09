#!/usr/bin/env bun
/**
 * Captures the reference of the public site: every view of
 * docs/design.md's pages × states grid, at 390 and 1280 px, in French
 * and dark mode, as PNG files for the « OnePiece.wiki, design » canvas.
 *
 *   bun run -F @onepiece-wiki/web build
 *   PORT=3100 bun apps/web/.output/server/index.mjs &
 *   bun run -F @onepiece-wiki/web reference:capture [baseUrl] [outDir]
 *
 * Capture a production build, never `vite dev`: the dev server injects
 * scripts that move the page as it opens. Long pages are cut at
 * MAX_HEIGHT; the full height is written beside each file in meta.json.
 * The position cookie is set per view and never shared between views.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

interface View {
  readonly id: string;
  readonly path: string;
  /** Reader position in manga chapters, or none declared. */
  readonly chapter?: number;
  readonly locale?: 'fr' | 'en';
  /** Keep the first-visit banner open. */
  readonly banner?: boolean;
  /** Open an overlay before the capture; captures the first screen only. */
  readonly open?: 'progress' | 'search';
  /** HTTP status the view must answer; 200 when absent. */
  readonly status?: number;
}

const VIEWS: readonly View[] = [
  { id: 'home-first-visit', path: '/', banner: true },
  { id: 'home', path: '/' },
  { id: 'home-en', path: '/', locale: 'en' },
  { id: 'home-ch50', path: '/', chapter: 50 },
  { id: 'progress-dialog', path: '/', open: 'progress' },
  { id: 'search-palette', path: '/', open: 'search' },
  { id: 'list-character', path: '/character' },
  { id: 'list-character-ch50', path: '/character', chapter: 50 },
  { id: 'list-devil-fruit', path: '/devil-fruit' },
  { id: 'list-crew', path: '/crew' },
  { id: 'list-location', path: '/location' },
  { id: 'list-arc', path: '/arc' },
  { id: 'list-saga', path: '/saga' },
  { id: 'list-volume', path: '/volume' },
  { id: 'list-manga-chapter', path: '/manga-chapter' },
  { id: 'list-anime-episode', path: '/anime-episode' },
  { id: 'list-weapon', path: '/weapon' },
  { id: 'character-full', path: '/character/monkey-d-luffy' },
  { id: 'character-full-ch50', path: '/character/monkey-d-luffy', chapter: 50 },
  { id: 'character-sabo-ch50', path: '/character/sabo', chapter: 50 },
  { id: 'character-sparse', path: '/character/bit' },
  { id: 'character-gallery', path: '/character/monkey-d-luffy/gallery' },
  { id: 'character-appearances', path: '/character/monkey-d-luffy/appearances' },
  { id: 'devil-fruit', path: '/devil-fruit/gomu-gomu-no-mi' },
  { id: 'devil-fruit-sparse', path: '/devil-fruit/nibi-nibi-no-mi' },
  { id: 'crew', path: '/crew/straw-hat-pirates' },
  { id: 'crew-former-members', path: '/crew/straw-hat-pirates/former-members' },
  { id: 'location', path: '/location/karai-bari-island' },
  { id: 'organization', path: '/organization/international-philanthropy-federation' },
  { id: 'ship', path: '/ship/sleeping-white-horse-of-the-forest' },
  { id: 'weapon', path: '/weapon/royal-drum-crown-7-shot-bliking-cannon' },
  { id: 'arc', path: '/arc/sabaody-archipelago' },
  { id: 'saga', path: '/saga/whole-cake-island' },
  { id: 'volume', path: '/volume/1' },
  { id: 'manga-chapter', path: '/manga-chapter/1' },
  { id: 'manga-chapter-latest', path: '/manga-chapter/1192' },
  { id: 'anime-episode', path: '/anime-episode/1' },
  { id: 'event', path: '/event/battle-of-marineford' },
  { id: 'sbs', path: '/sbs/volume-110' },
  { id: 'databook-card', path: '/databook-card/0073' },
  { id: 'document', path: '/document/luffy-first-wanted-poster' },
  { id: 'streaming-platform', path: '/streaming-platform/netflix' },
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

async function main(): Promise<void> {
  const base = process.argv[2] ?? 'http://localhost:3100';
  const out = resolve(process.argv[3] ?? 'dist/reference');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const captured: Captured[] = [];
  const wrong: string[] = [];
  try {
    for (const viewport of VIEWPORTS) {
      for (const view of VIEWS) {
        const context = await browser.newContext({
          viewport,
          deviceScaleFactor: 1,
          colorScheme: 'dark',
        });
        const cookies: { name: string; value: string; url: string; }[] = [
          { name: 'web_locale', value: view.locale ?? 'fr', url: base },
        ];
        if (view.banner !== true) {
          cookies.push({ name: 'web_progress_seen', value: '1', url: base });
        }
        if (view.chapter !== undefined) {
          cookies.push({
            name: 'web_progress',
            value: encodeURIComponent(JSON.stringify({ manga: view.chapter })),
            url: base,
          });
        }
        await context.addCookies(cookies);
        const page = await context.newPage();
        const response = await page.goto(base + view.path, { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        if (view.open === 'progress') {
          await page.locator('button[aria-haspopup="dialog"]').first().click();
        } else if (view.open === 'search') {
          await page.keyboard.press('Control+k');
          await page.keyboard.type('luf', { delay: 50 });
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
          path: view.path,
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
  writeFileSync(`${out}/meta.json`, `${JSON.stringify(captured, null, 1)}\n`);
  // oxlint-disable-next-line no-console
  console.log(`${captured.length} captures in ${out}`);
  if (wrong.length > 0) {
    // A wrong status means a stale build or a renamed slug: these captures are not the reference.
    // oxlint-disable-next-line no-console
    console.error(`Unexpected status:\n${wrong.join('\n')}`);
    process.exitCode = 1;
  }
}

await main();
