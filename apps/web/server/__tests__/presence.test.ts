/** What the order « par présence » is made of, read at the list's own address on the real artifact. */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProgressCursor } from '../progress.ts';

const DB_PATH = resolve(import.meta.dir, '../../../../dist/onepiece.db');
const cursor = (manga: number): ProgressCursor => ({ manga, anime: null });

describe.skipIf(!existsSync(DB_PATH))('presence (real artifact)', () => {
  test('presence is counted up to the position, at the public address of the list', async () => {
    const { buildTypeListView } = await import('../views.ts');
    const presenceAt = async (reader: ProgressCursor): Promise<number | undefined> =>
      (await buildTypeListView('characters', 'en', reader))?.items
        .find((item) => item.slug === 'nico-robin')?.presence;
    const early = await presenceAt(cursor(200)) ?? 0;
    expect(early).toBeGreaterThan(0);
    expect(await presenceAt(cursor(580)) ?? 0).toBeGreaterThan(early);
    expect(await presenceAt({ manga: null, anime: null })).toBe(0);
  });
});
