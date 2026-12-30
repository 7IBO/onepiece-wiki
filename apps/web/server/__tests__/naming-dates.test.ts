import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Needs the built base, like `views.test.ts`; skipped on a fresh clone.
const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');

// A page whose name is not reached shows its address, which gives it away (ADR-151).
test.skipIf(!existsSync(DB_PATH))(
  'no fact of a character, a fruit, a ship, a weapon or a technique is dated before the chapter that names it',
  async () => {
    const db = await import('../db.ts');
    const { entryOf } = await import('../entry.ts');
    const chapterOf = (source: string | null): number | null =>
      source?.startsWith('manga-chapter:') === true ? Number(source.split(':')[1]) : null;
    const early: string[] = [];
    for (const row of db.listGateKeys()) {
      if (!/^(character|devil-fruit|ship|weapon|technique):/.test(row.id)) continue;
      // Where the page really opens: a chapter that draws it counts too.
      const opens = chapterOf(entryOf(row.id));
      const named = db.listProperties(row.id)
        .filter((property) => property.property_id === 'name')
        .map((property) => chapterOf(property.since_source))
        .filter((n) => n !== null);
      if (opens !== null && named.length > 0 && opens < Math.min(...named)) early.push(row.id);
    }
    expect(early).toEqual([]);
  },
);

// Without a chapter, these links would show to every reader (ADR-155, ADR-156, ADR-157).
test.each([
  ['character', ['originates-from', 'belongs-to-race', 'uses-technique']],
  ['technique', ['enabled-by-fruit']],
])('every dated link of a %s says its chapter', async (type, dated) => {
  const root = resolve(import.meta.dirname, '../../../../data/universes/one-piece/entities', type);
  const undated: string[] = [];
  for await (const file of new Bun.Glob('*.json').scan(root)) {
    const { relations } = await Bun.file(resolve(root, file)).json();
    for (const link of relations ?? []) {
      if (!dated.includes(link.type)) continue;
      if (!link.qualifiers?.since) undated.push(file);
    }
  }
  expect(undated).toEqual([]);
});

// Teach took the Gura Gura from Whitebeard, and his page does not say so yet.
test('the fruit of a technique was eaten by one of its users', async () => {
  const root = resolve(import.meta.dirname, '../../../../data/universes/one-piece/entities');
  const eaten = new Set<string>();
  const wrong: string[] = [];
  const users = new Map<string, string[]>();
  for await (const file of new Bun.Glob('character/*.json').scan(root)) {
    const { id, relations } = await Bun.file(resolve(root, file)).json();
    for (const link of relations ?? []) {
      if (link.type === 'ate-fruit') eaten.add(`${id} ${link.target}`);
      if (link.type !== 'uses-technique') continue;
      users.set(link.target, [...(users.get(link.target) ?? []), id]);
    }
  }
  for await (const file of new Bun.Glob('technique/*.json').scan(root)) {
    const { id, relations } = await Bun.file(resolve(root, file)).json();
    for (const link of relations) {
      if (link.type !== 'enabled-by-fruit') continue;
      if (!users.get(id)?.some((user) => eaten.has(`${user} ${link.target}`))) wrong.push(id);
    }
  }
  expect(wrong).toEqual(['technique:gurash']);
});

// Known by an alias first: neither the title nor an epithet may say the name before its chapter.
test.skipIf(!existsSync(DB_PATH)).each([
  ['daz-bonez', 217, 'Mr. 1', 'Daz'],
  ['bentham', 532, 'Mr. 2 Bon Kurei', 'Bentham'],
  ['babe', 1024, 'Mr. 4', 'Babe'],
  ['buckingham-stussy', 1072, 'Miss Buckin', 'Stussy'],
  ['browndros-beardriguez', 1024, 'Brownbeard', 'Browndros'],
])('%s keeps the true name for chapter %i', async (slug, chapter, alias, hidden) => {
  const { buildEntityView } = await import('../views.ts');
  const { entryOf } = await import('../entry.ts');
  const opens = Number(entryOf(`character:${slug}`)?.split(':')[1]);
  const at = async (manga: number) => {
    const view = await buildEntityView('character', slug, 'en', { manga, anime: null }, null);
    if (view === null || view.kind !== 'entity') throw new Error(`expected a page for ${slug}`);
    return { name: view.name, said: JSON.stringify([view.name, view.infobox, view.properties]) };
  };
  for (const early of [opens, chapter - 1]) {
    const before = await at(early);
    expect(before.name).toBe(alias);
    expect(before.said).not.toContain(hidden);
  }
  expect((await at(chapter)).name).toContain(hidden);
});

test.skipIf(!existsSync(DB_PATH))(
  'with no position, a filter does not tell a race revealed later',
  async () => {
    const { buildTypeListView } = await import('../views.ts');
    const raceOf = async (slug: string, manga: number | null): Promise<string | undefined> => {
      const view = await buildTypeListView('character', 'en', { manga, anime: null });
      return view?.items.find((i) => i.slug === slug)?.facets['belongs-to-race'];
    };
    expect(await raceOf('kokoro', null)).toBeUndefined();
    expect(await raceOf('arlong', null)).toBe('race:fish-man');
    expect(await raceOf('kokoro', 424)).toBe('race:merfolk');
  },
);
