/**
 * The home page the CDN shares reaches readers whose cursor it ignores
 * (ADR-135). It must show none of them anything their own home page
 * would hide: no count, no type, no release title.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { isShareableHomeRender, withholdCorpusCounts } from '../shared-home';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');
const hasArtifact = existsSync(DB_PATH);

describe('isShareableHomeRender', () => {
  test('a document render without any cookie may be shared', () => {
    expect(isShareableHomeRender(true, undefined)).toBe(true);
    expect(isShareableHomeRender(true, ' ')).toBe(true);
  });

  test('a render from a cookie or for the browser is never shared', () => {
    expect(isShareableHomeRender(true, 'web_locale=fr')).toBe(false);
    expect(isShareableHomeRender(false, undefined)).toBe(false);
  });
});

describe.skipIf(!hasArtifact)('the shared home page (real artifact)', () => {
  test('carries no count, no type and no release title', async () => {
    const { buildHomeView } = await import('../views.ts');
    const shared = withholdCorpusCounts(await buildHomeView('en', { manga: null, anime: null }));
    expect(shared.totalEntities).toBeNull();
    expect(shared.groups).toEqual([]);
    expect(shared.reading).toBeNull();
    expect(shared.crossed).toEqual([]);
    for (const release of shared.releases) expect(release.title).toBeNull();
  });

  test('shows a reader at chapter 1 no release their own page would hide', async () => {
    const { buildHomeView } = await import('../views.ts');
    const shared = withholdCorpusCounts(await buildHomeView('en', { manga: null, anime: null }));
    const own = await buildHomeView('en', { manga: 1, anime: 1 });
    const key = (r: { sourceType: string; number: number | null; }): string =>
      `${r.sourceType}:${r.number}`;
    expect(shared.releases.map(key)).toEqual(own.releases.map(key));
  });
});
