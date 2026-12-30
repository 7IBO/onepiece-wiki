/**
 * The Relations tab against the real build artifact: what its list and
 * its map hold at a position. Skipped without `/dist/onepiece.db`.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { linkCount, type PageLinkGroup, pageLinks } from '../../src/lib/page-links';
import type { NeighbourEdge } from '../graph.ts';
import type { EntityView, ProgressCursor } from '../views.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');
const LATEST: ProgressCursor = { manga: 100_000, anime: 100_000 };

async function characterAt(slug: string, cursor: ProgressCursor): Promise<EntityView> {
  const { buildEntityView } = await import('../views.ts');
  const view = await buildEntityView('character', slug, 'en', cursor, null);
  if (view === null || view.kind !== 'entity') throw new Error(`expected a page for ${slug}`);
  return view;
}
async function amongAt(
  ids: readonly string[],
  cursor: ProgressCursor,
): Promise<readonly NeighbourEdge[]> {
  const { linksAmong } = await import('../graph.ts');
  return linksAmong(ids, 'en', cursor);
}
const idsOf = (groups: readonly PageLinkGroup[]): readonly string[] =>
  groups.flatMap((group) => group.items.map((item) => item.target.id));

describe.skipIf(!existsSync(DB_PATH))('the links of a page', () => {
  test('the crew and the fruit of the overview are in the list, each page once', async () => {
    const groups = pageLinks(await characterAt('monkey-d-luffy', LATEST));
    const ids = idsOf(groups);
    expect(ids).toContain('crew:straw-hat-pirates');
    expect(ids.filter((id) => id.startsWith('devil-fruit:'))).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(linkCount(groups)).toBe(ids.length);
  });

  test('both directions of a mutual relation are one group', async () => {
    const groups = pageLinks(await characterAt('monkey-d-luffy', LATEST));
    const family = groups.filter((group) => group.key.startsWith('family-of'));
    expect(family).toHaveLength(1);
    expect(idsOf(family)).toEqual(
      expect.arrayContaining(['character:sabo', 'character:portgas-d-ace']),
    );
  });

  test('a link that ended says so, and only once the reader is there', async () => {
    const endAt = async (manga: number): Promise<string | null | undefined> => {
      const groups = pageLinks(await characterAt('nami', { manga, anime: null }));
      const staff = groups.flatMap((group) => group.items)
        .find((item) => item.target.id === 'weapon:clima-tact');
      return staff === undefined ? undefined : staff.until?.id ?? null;
    };
    expect(await endAt(189)).toBeUndefined();
    expect(await endAt(367)).toBeNull();
    expect(await endAt(368)).toBe('manga-chapter:368');
  });

  test('no tab when the overview already shows every link', async () => {
    // At chapter 1, Luffy has an origin and the fruit his box says he ate.
    const view = await characterAt('monkey-d-luffy', { manga: 1, anime: 0 });
    const shown = view.relations.filter((group) => group.key === 'held-by.inverse');
    expect(shown).toHaveLength(1);
    expect(pageLinks({ ...view, relations: shown })).toEqual([]);
  });

  test('a link between two neighbours waits for both of them', async () => {
    const ids = ['character:portgas-d-ace', 'character:sabo'];
    expect(await amongAt(ids, LATEST)).toEqual([
      { from: 'character:portgas-d-ace', to: 'character:sabo', label: 'Family of' },
    ]);
    // Ace is met long before Sabo; they are sworn brothers from chapter 585.
    expect(await amongAt(ids, { manga: 582, anime: null })).toEqual([]);
    expect(await amongAt([...ids].reverse(), { manga: 584, anime: null })).toEqual([]);
    expect(await amongAt(ids, { manga: 585, anime: null })).toHaveLength(1);
  });
});
