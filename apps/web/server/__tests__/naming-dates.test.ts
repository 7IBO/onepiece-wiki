import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Needs the built base, like `views.test.ts`; skipped on a fresh clone.
const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');

// A page whose name is not reached shows its address, which gives it away (ADR-151).
test.skipIf(!existsSync(DB_PATH))(
  'no fact of a character, a fruit, a ship or a weapon is dated before the chapter that names it',
  async () => {
    const db = await import('../db.ts');
    const chapterOf = (source: string | null): number | null =>
      source?.startsWith('manga-chapter:') === true ? Number(source.split(':')[1]) : null;
    const early: string[] = [];
    for (const row of db.listGateKeys()) {
      if (!/^(character|devil-fruit|ship|weapon):/.test(row.id)) continue;
      const opens = chapterOf(row.first_appearance_source);
      const named = db.listProperties(row.id)
        .filter((property) => property.property_id === 'name')
        .map((property) => chapterOf(property.since_source))
        .filter((n) => n !== null);
      if (opens !== null && named.length > 0 && opens < Math.min(...named)) early.push(row.id);
    }
    expect(early).toEqual([]);
  },
);

// Known by an alias first: neither the title nor an epithet may say the name before its chapter.
test.skipIf(!existsSync(DB_PATH)).each([
  ['daz-bonez', 217, 'Mr. 1', 'Daz'],
  ['bentham', 532, 'Mr. 2 Bon Kurei', 'Bentham'],
  ['babe', 1024, 'Mr. 4', 'Babe'],
  ['buckingham-stussy', 1072, 'Miss Buckin', 'Stussy'],
  ['browndros-beardriguez', 1024, 'Brownbeard', 'Browndros'],
])('%s keeps the true name for chapter %i', async (slug, chapter, alias, hidden) => {
  const { buildEntityView } = await import('../views.ts');
  const at = async (manga: number) => {
    const view = await buildEntityView('character', slug, 'en', { manga, anime: null }, null);
    if (view === null || view.kind !== 'entity') throw new Error(`expected a page for ${slug}`);
    return { name: view.name, said: JSON.stringify([view.name, view.infobox, view.properties]) };
  };
  const before = await at(chapter - 1);
  expect(before.name).toBe(alias);
  expect(before.said).not.toContain(hidden);
  expect((await at(chapter)).name).toContain(hidden);
});
