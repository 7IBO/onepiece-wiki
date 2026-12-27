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
