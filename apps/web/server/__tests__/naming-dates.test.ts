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
