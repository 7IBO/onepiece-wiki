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

  test('an arc says its saga, its rank, its length and its volumes', async () => {
    const facts = await factsOf('arcs', 'arlong-park', far);
    expect(byKey(facts, 'saga')?.rank).toMatchObject({ n: 5, of: 6 });
    const chapters = byKey(facts, 'holds:manga-chapter');
    expect(chapters?.count).toBe(27);
    expect([chapters?.span?.from.slug, chapters?.span?.to.slug]).toEqual(['69', '95']);
    const volumes = byKey(facts, 'across:volume');
    expect([volumes?.span?.from.slug, volumes?.span?.to.slug]).toEqual(['8', '11']);
  });

  test('a volume names the arcs its chapters sit in', async () => {
    const facts = await factsOf('volumes', '8', far);
    expect(byKey(facts, 'across:arc')?.links.map((chip) => chip.id))
      .toEqual(['arc:baratie', 'arc:arlong-park']);
  });

  test('a container still running at the position does not say its length', async () => {
    const facts = await factsOf('chapters', '75', { manga: 80, anime: null });
    const arc = byKey(facts, 'arc');
    expect(arc?.rank).toMatchObject({ n: 7, of: null });
    const chapters = byKey(
      await factsOf('arcs', 'arlong-park', { manga: 80, anime: null }),
      'holds:manga-chapter',
    );
    expect(chapters?.span?.to.slug).toBe('80');
  });
});
