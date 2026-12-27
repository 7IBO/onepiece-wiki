/**
 * Where an arc opens, on the real build artifact: an arc held in both
 * media opens at its first chapter, the original's (ADR-144), and an
 * arc of the anime alone at its first episode. Skipped without
 * `/dist/onepiece.db`.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProgressCursor } from '../views.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');

const cursor = (manga: number | null = null, anime: number | null = null): ProgressCursor => ({
  manga,
  anime,
});

describe.skipIf(!existsSync(DB_PATH))('the arcs, in both media', () => {
  test('an arc held by chapters opens at its first chapter, whatever its episodes', async () => {
    const db = await import('../db.ts');
    const wrong: string[] = [];
    for (const row of db.listEntitiesByType('arc')) {
      const chapters = db.listRelationsFrom(row.id)
        .map((edge) => edge.target_entity_id)
        .filter((id) => id.startsWith('manga-chapter:'))
        .map((id) => Number(id.slice('manga-chapter:'.length)));
      if (chapters.length === 0) continue;
      const first = `manga-chapter:${Math.min(...chapters)}`;
      if (row.first_appearance_source !== first) {
        wrong.push(`${row.id} ${row.first_appearance_source}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  test('a reader of the manga alone meets an arc the anime holds by more episodes', async () => {
    const { isEntityIdVisible } = await import('../entry.ts');
    // Loguetown: chapters 96 to 100, seven episodes.
    expect(isEntityIdVisible('arc:loguetown', cursor(95))).toBe(false);
    expect(isEntityIdVisible('arc:loguetown', cursor(96))).toBe(true);
  });

  test('the arc of Elbaph opens at chapter 1126, the first of the arc', async () => {
    const { isEntityIdVisible } = await import('../entry.ts');
    expect(isEntityIdVisible('arc:elbaph', cursor(1125, 1155))).toBe(false);
    expect(isEntityIdVisible('arc:elbaph', cursor(1126))).toBe(true);
  });

  test('an anime-only arc opens at its first episode', async () => {
    const { isEntityIdVisible } = await import('../entry.ts');
    // Silver Mine: episodes 747 to 750, no chapter.
    expect(isEntityIdVisible('arc:silver-mine', cursor(1100, 746))).toBe(false);
    expect(isEntityIdVisible('arc:silver-mine', cursor(1100, 747))).toBe(true);
  });
});
