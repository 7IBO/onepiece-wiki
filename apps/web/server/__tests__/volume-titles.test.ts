/**
 * A volume bears the name of a chapter it holds: volume 103 is « Warrior
 * of Liberation », chapter 1044. Its title waits for its last chapter,
 * on the page, in the lists, the links and the search, and for a reader
 * who gave no position. Read on the real artifact, not a fixture.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadFiche } from '../../src/lib/fiche.ts';
import type { Reader } from '../../src/lib/reader.ts';
import type { ProgressCursor } from '../progress.ts';
import { buildSearchView } from '../search.ts';
import { buildEntityView, buildTypeListView, EMPTY_CURSOR } from '../views.ts';

const hasArtifact = existsSync(resolve(import.meta.dir, '../../../../dist/onepiece.db'));
const TITLE = 'Warrior of Liberation';
/** Volume 103 holds chapters 1036 to 1046. */
const INSIDE = [1036, 1043, 1044, 1045];
const chapter = (manga: number): ProgressCursor => ({ manga, anime: null });
const nobody: Reader = {
  locale: 'en',
  cursor: EMPTY_CURSOR,
  gate: EMPTY_CURSOR,
  positioned: false,
  extent: chapter(1192),
};

describe.skipIf(!hasArtifact)('a volume title waits for its last chapter', () => {
  test('before it, no page around the volume says it', async () => {
    for (const n of INSIDE) {
      for (
        const [type, slug] of [['volume', '103'], ['manga-chapter', '1036'], [
          'arc',
          'wano-country',
        ]]
      ) {
        const view = await buildEntityView(type ?? '', slug ?? '', 'en', chapter(n));
        // Chapter 1044 has that name too, read from 1044 on.
        if (n < 1044) expect(JSON.stringify(view)).not.toContain(TITLE);
      }
      const volume = await buildEntityView('volume', '103', 'en', chapter(n));
      expect(volume?.name).toBe('Volume 103');
    }
  });

  test('from its last chapter, it is named', async () => {
    const volume = await buildEntityView('volume', '103', 'en', chapter(1046));
    expect(volume?.name).toBe(TITLE);
  });

  test('without a position, neither the list nor its page names it', async () => {
    const list = await buildTypeListView('volume', 'en', EMPTY_CURSOR);
    expect(list?.items.length).toBeGreaterThan(100);
    for (const item of list?.items ?? []) expect(item.name).toBe(`Volume ${item.ordinal}`);
    const page = await loadFiche('volumes', '103', nobody, null);
    expect(JSON.stringify(page?.view)).not.toContain(TITLE);
  });

  test('an SBS page opens at the first chapter of its volume', async () => {
    const page = await loadFiche('sbs', 'volume-110', nobody, null);
    expect(page?.drawnAt).toMatchObject({ axis: 'manga', n: 1111 });
    expect(JSON.stringify(page?.view)).not.toContain('Upheaval');
  });

  test('the search finds it by its title only once it is read', async () => {
    const found = async (cursor: ProgressCursor): Promise<boolean> =>
      (await buildSearchView(TITLE, 'en', cursor)).results.some((hit) => hit.id === 'volume:103');
    expect(await found(EMPTY_CURSOR)).toBe(false);
    expect(await found(chapter(1045))).toBe(false);
    expect(await found(chapter(1046))).toBe(true);
    // With a typo, the second pass finds nothing more.
    const typo = await buildSearchView('warior of liberatoin', 'en', chapter(1043));
    expect(typo.results.some((hit) => hit.id === 'volume:103')).toBe(false);
  });

  test('its number finds it at any time, in both languages, once its page is open', async () => {
    const first = async (query: string, cursor: ProgressCursor): Promise<string | undefined> =>
      (await buildSearchView(query, 'fr', cursor)).results[0]?.id;
    expect(await first('tome 103', EMPTY_CURSOR)).toBe('volume:103');
    expect(await first('Volume 103', chapter(1043))).toBe('volume:103');
    expect(await first('chapitre 1044', EMPTY_CURSOR)).toBe('manga-chapter:1044');
    expect(await first('tome 103', chapter(1000))).not.toBe('volume:103');
  });

  test('the appearances of a page are titled by their medium', async () => {
    const luffy = await buildEntityView('character', 'monkey-d-luffy', 'fr', EMPTY_CURSOR);
    const labels = luffy?.kind === 'entity' ? luffy.appearances.map((group) => group.label) : [];
    expect([...labels].sort()).toEqual(['Chapitres', 'Épisodes']);
  });
});
