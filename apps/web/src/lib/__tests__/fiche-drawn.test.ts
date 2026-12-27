import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolveDbPath } from '../../../server/db';
import { loadFiche } from '../fiche';
import type { Reader } from '../reader';

const nobody: Reader = {
  locale: 'en',
  cursor: { manga: null, anime: null },
  gate: { manga: null, anime: null },
  positioned: false,
  extent: { manga: 1170, anime: 1170 },
};

describe.skipIf(!existsSync(resolveDbPath()))('the bar of a page drawn at both debuts', () => {
  test('names the chapter the page really reaches, not a lower one', async () => {
    // First seen in an episode whose adaptation already reaches past its first chapter.
    const alice = await loadFiche('characters', 'alice', nobody, null);
    const both = alice?.drawnBoth ?? null;
    expect(both).not.toBeNull();
    const sight = alice?.drawnAt;
    expect(sight !== null && sight !== 'undated' && sight?.axis).toBe('anime');
    expect(both?.manga ?? 0).toBeGreaterThan(487);
  });

  test('a page with one debut is drawn at it alone', async () => {
    const clover = await loadFiche('characters', 'clou-d-clover', nobody, null);
    expect(clover?.drawnBoth).toBeNull();
    const sight = clover?.drawnAt;
    expect(sight !== null && sight !== 'undated' ? [sight?.axis, sight?.n] : null).toEqual([
      'manga',
      391,
    ]);
  });
});

describe.skipIf(!existsSync(resolveDbPath()))(
  'a page nothing dates, for a reader with no position',
  () => {
    test('opens with its undated facts, and says it is drawn before everything', async () => {
      // The arc of Elbaph: no chapter, episode or dated page links to it yet.
      const elbaph = await loadFiche('arcs', 'elbaph', nobody, null);
      expect(elbaph?.view.kind).toBe('entity');
      expect(elbaph?.drawnAt).toBe('undated');
    });

    test('keeps its links to other pages nothing dates', async () => {
      // Ann and the fruit she ate: neither is placed in the story yet.
      const ann = await loadFiche('characters', 'ann', nobody, null);
      expect(JSON.stringify(ann?.view)).toContain('bijo-bijo-no-mi');
    });

    test('closes once a position short of the end is given', async () => {
      const at = { manga: 1100, anime: 1100 };
      const reader: Reader = { ...nobody, cursor: at, gate: at, positioned: true };
      const elbaph = await loadFiche('arcs', 'elbaph', reader, null);
      expect(elbaph?.view.kind === 'gated' ? elbaph.view.undated : null).toBe(true);
    });
  },
);

describe.skipIf(!existsSync(resolveDbPath()))(
  'a page drawn at its first sight, for a reader with no position',
  () => {
    // Ace's bounty carries no date: it may come after chapter 154, where his page stops.
    test('holds a spoiler-sensitive value nothing places', async () => {
      const ace = await loadFiche('characters', 'portgas-d-ace', nobody, null);
      const box = ace?.view.kind === 'entity' ? ace.view.infobox.map((row) => row.id) : null;
      expect(box).toContain('name');
      expect(box).not.toContain('bounty');
    });

    test('shows them on a page nothing dates, as the lists do', async () => {
      // The Nibi Nibi no Mi: no chapter places it, nor its classification.
      const nibi = await loadFiche('devil-fruits', 'nibi-nibi-no-mi', nobody, null);
      const box = nibi?.view.kind === 'entity' ? nibi.view.infobox.map((row) => row.id) : null;
      expect(nibi?.drawnAt).toBe('undated');
      expect(box).toContain('classification');
    });
  },
);
