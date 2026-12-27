/**
 * The box's derived rows against the real build artifact. Skipped when
 * `/dist/onepiece.db` has not been built, like views.test.ts.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { FactView } from '../facts.ts';
import type { ProgressCursor } from '../views.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');
const hasArtifact = existsSync(DB_PATH);

async function factsOf(
  type: string,
  slug: string,
  cursor: ProgressCursor,
): Promise<readonly FactView[]> {
  const { buildEntityView } = await import('../views.ts');
  const view = await buildEntityView(type, slug, 'fr', cursor, null);
  if (view === null || view.kind !== 'entity') throw new Error(`expected a page for ${slug}`);
  return view.facts;
}

const byKey = (facts: readonly FactView[], key: string): FactView | undefined =>
  facts.find((item) => item.key === key);

describe.skipIf(!hasArtifact)('the rows a page reads off its links', () => {
  const far: ProgressCursor = { manga: 1100, anime: 1100 };

  test('a chapter says its volume, its arc and its rank there, and its episode', async () => {
    const facts = await factsOf('chapters', '69', far);
    expect(byKey(facts, 'volume')?.links.map((chip) => chip.id)).toEqual(['volume:8']);
    const arc = byKey(facts, 'arc');
    expect(arc?.links.map((chip) => chip.id)).toEqual(['arc:arlong-park']);
    expect(arc?.rank).toMatchObject({ n: 1, of: 27, type: 'manga-chapter' });
    expect(byKey(facts, 'adapted-by')?.links.map((chip) => chip.id)).toContain('anime-episode:31');
  });

  test('an episode says which chapters it adapts, in order', async () => {
    const facts = await factsOf('episodes', '31', far);
    expect(byKey(facts, 'adapted-by.inverse')?.links.map((chip) => chip.slug))
      .toEqual(['69', '70', '71']);
  });

  test('an arc says its saga and its rank there, its length and its volumes', async () => {
    const facts = await factsOf('arcs', 'arlong-park', far);
    expect(byKey(facts, 'saga')?.rank).toMatchObject({ n: 5, of: null });
    const chapters = byKey(facts, 'holds:manga-chapter');
    expect(chapters).toMatchObject({ count: 27, complete: true });
    expect([chapters?.span?.from.slug, chapters?.span?.to.slug]).toEqual(['69', '95']);
    const volumes = byKey(facts, 'across:volume');
    expect([volumes?.span?.from.slug, volumes?.span?.to.slug]).toEqual(['8', '11']);
  });

  test('a volume names the arcs its chapters sit in, however many', async () => {
    const eight = await factsOf('volumes', '8', far);
    expect(byKey(eight, 'across:arc')?.links.map((chip) => chip.id))
      .toEqual(['arc:baratie', 'arc:arlong-park']);
    const twelve = await factsOf('volumes', '12', far);
    expect(byKey(twelve, 'across:arc')?.links.length).toBe(3);
  });

  test('a container still running at the position does not say its length', async () => {
    const chapter = await factsOf('chapters', '75', { manga: 80, anime: null });
    expect(byKey(chapter, 'arc')?.rank).toMatchObject({ n: 7, of: null });
    const arc = await factsOf('arcs', 'arlong-park', { manga: 80, anime: null });
    expect(byKey(arc, 'holds:manga-chapter')).toMatchObject({ count: 12, complete: false });
    expect(byKey(arc, 'holds:manga-chapter')?.span?.to.slug).toBe('80');
  });

  test('a saga never says how many arcs it has', async () => {
    const facts = await factsOf('arcs', 'post-war', { manga: 581, anime: 410 });
    expect(byKey(facts, 'saga')?.rank?.of).toBeNull();
  });

  test('a saga counts chapters and episodes, and says no length while it runs', async () => {
    const facts = await factsOf('sagas', 'east-blue', { manga: 96, anime: 48 });
    expect(byKey(facts, 'holds:arc')).toBeUndefined();
    expect(byKey(facts, 'holds:manga-chapter')).toMatchObject({ count: 96, complete: false });
    expect(byKey(facts, 'holds:anime-episode')?.complete).toBe(false);
    const over = await factsOf('sagas', 'east-blue', far);
    expect(byKey(over, 'holds:manga-chapter')).toMatchObject({ count: 100, complete: true });
  });

  test('the last arc published is never told complete', async () => {
    const facts = await factsOf('arcs', 'egghead', far);
    expect(byKey(facts, 'holds:manga-chapter')?.complete).toBe(false);
  });

  test('an episode names the chapters it adapts up to the position, no further', async () => {
    const facts = await factsOf('episodes', '31', { manga: 70, anime: 31 });
    const row = byKey(facts, 'adapted-by.inverse');
    expect(row?.links.map((chip) => chip.slug)).toEqual(['69', '70']);
    expect(row?.consumes).toBe('adapted-by.inverse');
    const chapter = await factsOf('chapters', '435', { manga: 1100, anime: 316 });
    expect(byKey(chapter, 'adapted-by')?.links.map((chip) => chip.slug)).toEqual(['316']);
  });

  test('an arc is over once a later one has begun, even one the reader cannot see', async () => {
    const manga = { manga: 1043, anime: null };
    const arc = await factsOf('arcs', 'arlong-park', manga);
    expect(byKey(arc, 'holds:manga-chapter')).toMatchObject({ count: 27, complete: true });
    const chapter = await factsOf('chapters', '69', manga);
    expect(byKey(chapter, 'arc')?.rank).toMatchObject({ n: 1, of: 27 });
  });

  test('a manga reader is not told which episodes adapt a chapter', async () => {
    const facts = await factsOf('chapters', '69', { manga: 1100, anime: null });
    expect(byKey(facts, 'adapted-by')).toBeUndefined();
  });
});
