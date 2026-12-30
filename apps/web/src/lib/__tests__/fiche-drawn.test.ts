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
    const asashichi = await loadFiche('characters', 'asashichi', nobody, null);
    expect(asashichi?.drawnBoth).toBeNull();
    const sight = asashichi?.drawnAt;
    expect(sight !== null && sight !== 'undated' ? [sight?.axis, sight?.n] : null).toEqual([
      'manga',
      1024,
    ]);
  });
});

describe.skipIf(!existsSync(resolveDbPath()))(
  'a page nothing dates, for a reader with no position',
  () => {
    test('opens with its undated facts, and says it is drawn before everything', async () => {
      // The Ame Ame no Mi, a fruit of a film: no chapter, episode or
      // dated page links to it.
      const fruit = await loadFiche('devil-fruits', 'ame-ame-no-mi', nobody, null);
      expect(fruit?.view.kind).toBe('entity');
      expect(fruit?.drawnAt).toBe('undated');
    });

    test('keeps its links to other pages nothing dates', async () => {
      // Ann and the fruit she ate: neither is placed in the story yet.
      const ann = await loadFiche('characters', 'ann', nobody, null);
      expect(JSON.stringify(ann?.view)).toContain('bijo-bijo-no-mi');
    });

    test('closes once a position short of the end is given', async () => {
      const at = { manga: 1100, anime: 1100 };
      const reader: Reader = { ...nobody, cursor: at, gate: at, positioned: true };
      const fruit = await loadFiche('devil-fruits', 'ame-ame-no-mi', reader, null);
      expect(fruit?.view.kind === 'gated' ? fruit.view.undated : null).toBe(true);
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
