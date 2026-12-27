/**
 * A page nothing dates, on the real build artifact: hidden from a
 * reader who gave a position, wherever it could show (WEB_APP.md,
 * spoiler gating, rule 5). Skipped without `/dist/onepiece.db`.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProgressCursor } from '../views.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');
const hasArtifact = existsSync(DB_PATH);

const cursor = (manga: number | null = null, anime: number | null = null): ProgressCursor => ({
  manga,
  anime,
});

describe.skipIf(!hasArtifact)('a page nothing dates', () => {
  // No chapter, episode or dated page links to the arc of Elbaph yet:
  // it could come after any position.
  const endOfBase = async (): Promise<ProgressCursor> => {
    const { maxOrdinal } = await import('../db.ts');
    return cursor(maxOrdinal('manga-chapter'), maxOrdinal('anime-episode'));
  };

  test('shows with no position and at the end of the base, never in between', async () => {
    const { isEntityIdVisible } = await import('../entry.ts');
    await (await import('../catalogue.ts')).getCatalogue();
    expect(isEntityIdVisible('arc:elbaph', cursor())).toBe(true);
    expect(isEntityIdVisible('arc:elbaph', cursor(1100, 1100))).toBe(false);
    expect(isEntityIdVisible('arc:elbaph', await endOfBase())).toBe(true);
  });

  test('is closed by its page, which says it is not dated', async () => {
    const { buildEntityView } = await import('../views.ts');
    const closed = await buildEntityView('arcs', 'elbaph', 'en', cursor(1100, 1100), null);
    expect(closed?.kind === 'gated' ? closed.undated : null).toBe(true);
    const later = await buildEntityView('chapters', '1150', 'en', cursor(1100), null);
    expect(later?.kind === 'gated' ? later.undated : null).toBe(false);
    expect((await buildEntityView('arcs', 'elbaph', 'en', await endOfBase(), null))?.kind).toBe(
      'entity',
    );
  });

  test('stays out of every list at ch. 1, 50, 580 and 1043', async () => {
    const { buildTypeListView } = await import('../views.ts');
    const { isUndated } = await import('../entry.ts');
    const db = await import('../db.ts');
    const undated = new Map<string, Set<string>>();
    for (const { type } of db.listTypeCounts()) {
      const slugs = db.listEntitiesByType(type).filter(isUndated).map((row) => row.slug);
      if (slugs.length > 0) undated.set(type, new Set(slugs));
    }
    expect(undated.get('arc')?.has('elbaph')).toBe(true);
    for (const n of [1, 50, 580, 1043]) {
      for (const [type, slugs] of undated) {
        const list = await buildTypeListView(type, 'en', cursor(n));
        const leaked = (list?.items ?? []).filter((item) => slugs.has(item.slug));
        expect({ n, type, leaked: leaked.map((item) => item.slug) }).toEqual({
          n,
          type,
          leaked: [],
        });
      }
    }
  });

  test('stays out of the search and of the links to it', async () => {
    const { buildSearchView } = await import('../search.ts');
    const { isEdgeVisible } = await import('../entry.ts');
    const db = await import('../db.ts');
    const hits = async (at: ProgressCursor) =>
      (await buildSearchView('elbaph', 'en', at)).results.map((result) => result.id);
    expect(await hits(cursor(1100, 1100))).not.toContain('arc:elbaph');
    expect(await hits(await endOfBase())).toContain('arc:elbaph');
    // Artur Bacca is dated; the fruit he ate is not.
    const ate = db.listRelationsFrom('character:artur-bacca')
      .find((edge) => edge.target_entity_id === 'devil-fruit:dero-dero-no-mi');
    expect(ate).toBeDefined();
    if (ate !== undefined) expect(isEdgeVisible(ate, cursor(1100, 1100))).toBe(false);
  });

  test('a page of the works or the real world stays open at every position', async () => {
    const { getCatalogue } = await import('../catalogue.ts');
    const { isEntityIdVisible, isUndated } = await import('../entry.ts');
    const db = await import('../db.ts');
    await getCatalogue();
    for (const type of ['databook-card', 'streaming-platform', 'reference']) {
      const rows = db.listEntitiesByType(type);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect({ id: row.id, undated: isUndated(row) }).toEqual({ id: row.id, undated: false });
        expect({ id: row.id, met: isEntityIdVisible(row.id, cursor(50)) }).toEqual({
          id: row.id,
          met: true,
        });
      }
    }
  });

  test('a link to where a work is read or watched is never withheld', async () => {
    const { isEdgeVisible } = await import('../entry.ts');
    const edge = {
      target_entity_id: 'streaming-platform:crunchyroll',
      qualifiers: null,
      since_source: null,
      until_source: null,
      epistemic_status: 'true',
      label: null,
      is_inferred: false,
    };
    expect(isEdgeVisible({ ...edge, relation_type: 'available-on' }, cursor(50))).toBe(true);
    // Any other link to a page not met is withheld, a later chapter's as well.
    const elbaph = { ...edge, target_entity_id: 'arc:elbaph', relation_type: 'features' };
    expect(isEdgeVisible(elbaph, cursor(50))).toBe(false);
    const later = { ...edge, target_entity_id: 'manga-chapter:60', relation_type: 'features' };
    expect(isEdgeVisible(later, cursor(50))).toBe(false);
  });
});
