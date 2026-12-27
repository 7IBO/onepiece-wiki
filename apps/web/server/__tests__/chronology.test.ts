/**
 * The chronology on the real build artifact: what a reader sees at a
 * position, and above all what never reaches them (an arc not started,
 * the end of an arc not over, a chapter or an episode past the position
 * on either axis). Skipped without `/dist/onepiece.db`.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ChronologyArcView, ChronologyReader, ChronologyView } from '../chronology.ts';
import type { ProgressCursor } from '../views.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');

async function readerAt(manga: number | null, anime: number | null): Promise<ChronologyReader> {
  const db = await import('../db.ts');
  const { gateCursor } = await import('../progress.ts');
  const cursor: ProgressCursor = { manga, anime };
  return {
    locale: 'en',
    cursor,
    gate: gateCursor(cursor, db.listAdaptations()),
    extent: { manga: db.maxOrdinal('manga-chapter'), anime: db.maxOrdinal('anime-episode') },
  };
}

async function chronologyAt(
  manga: number | null,
  anime: number | null,
  requested: string | null = null,
): Promise<ChronologyView> {
  const { buildChronology } = await import('../chronology.ts');
  const { buildProgressPicker } = await import('../views.ts');
  return buildChronology(await buildProgressPicker('en'), await readerAt(manga, anime), requested);
}

const arcsOf = (view: ChronologyView): readonly ChronologyArcView[] =>
  view.sagas.flatMap((saga) => saga.arcs);
const arc = (view: ChronologyView, id: string): ChronologyArcView | undefined =>
  arcsOf(view).find((entry) => entry.id === id);

/** No number past the reader's position on either axis they reached. */
function withinReach(view: ChronologyView, reached: ProgressCursor): string[] {
  const other = view.axis === 'manga' ? 'anime' : 'manga';
  const wrong: string[] = [];
  for (const entry of arcsOf(view)) {
    const limits = [[entry.main, reached[view.axis]], [entry.other, reached[other]]] as const;
    for (const [span, limit] of limits) {
      if (span === null || limit === null) continue;
      if (span.from > limit || (span.to !== null && span.to > limit)) {
        wrong.push(`${entry.id} ${JSON.stringify(span)} past ${limit}`);
      }
    }
  }
  return wrong;
}

describe.skipIf(!existsSync(DB_PATH))('the chronology', () => {
  test('without a position, every arc, the last one published still running', async () => {
    const { buildProgressPicker } = await import('../views.ts');
    const picker = await buildProgressPicker('en');
    const view = await chronologyAt(null, null);
    expect(view.axes).toEqual(['manga', 'anime']);
    expect(view.axis).toBe('manga');
    expect(view.position).toBeNull();
    const withChapters = picker.sagas.flatMap((saga) => saga.arcs)
      .filter((entry) => entry.range.manga !== null);
    const arcs = arcsOf(view);
    expect(arcs.map((entry) => entry.id)).toEqual(withChapters.map((entry) => entry.id));
    expect(arcs.at(-1)?.id).toBe('arc:elbaph');
    expect(arcs.at(-1)?.main).toEqual({ from: 1126, to: null });
    expect(arcs.at(-1)?.other?.to).toBeNull();
    expect(arcs.slice(0, -1).every((entry) => entry.main.to !== null)).toBe(true);
    expect(arcs.some((entry) => entry.here)).toBe(false);
  });

  test('at chapter 1043, Wano is under way and nothing after it is sent', async () => {
    const view = await chronologyAt(1043, null);
    // A chapter alone: the manga axis only.
    expect(view.axes).toEqual(['manga']);
    expect(view.position).toBe(1043);
    expect(view.scale).toBe(1043);
    expect(withinReach(view, { manga: 1043, anime: null })).toEqual([]);
    const arcs = arcsOf(view);
    expect(arcs.filter((entry) => entry.here).map((entry) => entry.id)).toEqual([
      'arc:wano-country',
    ]);
    expect(arcs.at(-1)?.id).toBe('arc:wano-country');
    // Under way: where it started on both axes, never where it ends.
    expect(arc(view, 'arc:wano-country')?.main).toEqual({ from: 909, to: null });
    expect(arc(view, 'arc:wano-country')?.other).toEqual({ from: 890, to: null });
    // Over: its whole span, also on the anime the reader never gave.
    expect(arc(view, 'arc:romance-dawn')?.main).toEqual({ from: 1, to: 7 });
    expect(arc(view, 'arc:romance-dawn')?.other).toEqual({ from: 1, to: 3 });
    expect(arc(view, 'arc:romance-dawn')?.href).toBe('/arcs/romance-dawn');
  });

  test('on the last chapter of an arc, the arc is not over yet', async () => {
    const view = await chronologyAt(1057, null);
    expect(arc(view, 'arc:wano-country')?.main).toEqual({ from: 909, to: null });
    expect(arc(view, 'arc:wano-country')?.other?.to).toBeNull();
    const marine = await chronologyAt(580, null);
    expect(arc(marine, 'arc:marineford')?.main).toEqual({ from: 550, to: null });
  });

  test('up to date, the arc still running shows no end', async () => {
    const view = await chronologyAt(1192, 1178);
    expect(arc(view, 'arc:elbaph')?.main.to).toBeNull();
    expect(arc(view, 'arc:elbaph')?.other?.to).toBeNull();
  });

  test('an episode alone follows the anime, the chapters cut where its episodes reach', async () => {
    const reader = await readerAt(null, 420);
    const view = await chronologyAt(null, 420, 'manga');
    expect(view.axes).toEqual(['anime']);
    expect(view.axis).toBe('anime');
    expect(view.position).toBe(420);
    expect(withinReach(view, reader.gate)).toEqual([]);
    const lily = arc(view, 'arc:amazon-lily');
    expect(lily?.here).toBe(true);
    expect(lily?.main).toEqual({ from: 408, to: null });
    expect(lily?.other?.to).toBeNull();
    for (const episode of [4, 55, 205, 489, 574, 888, 1100]) {
      const at = await chronologyAt(null, episode);
      expect(withinReach(at, (await readerAt(null, episode)).gate)).toEqual([]);
    }
  });

  test('with both, an arc whose chapters are not reached stays out of the anime axis', async () => {
    const view = await chronologyAt(500, 1000, 'anime');
    expect(view.axes).toEqual(['manga', 'anime']);
    expect(view.axis).toBe('anime');
    expect(arc(view, 'arc:dressrosa')).toBeUndefined();
    expect(arc(view, 'arc:wano-country')).toBeUndefined();
    expect(withinReach(view, { manga: 500, anime: 1000 })).toEqual([]);
    const ahead = await chronologyAt(1043, 1100, 'anime');
    expect(withinReach(ahead, { manga: 1043, anime: 1100 })).toEqual([]);
    const behind = await chronologyAt(1100, 500, 'manga');
    expect(withinReach(behind, { manga: 1100, anime: 500 })).toEqual([]);
  });

  test('an axis the reader did not give is never shown, whatever the address asks', async () => {
    expect((await chronologyAt(1043, null, 'anime')).axis).toBe('manga');
    expect((await chronologyAt(null, null, 'nonsense')).axis).toBe('manga');
  });

  test('every chapter, as a reader of the manga alone: nothing past the position', async () => {
    const wrong: string[] = [];
    for (let n = 1; n <= 1192; n += 7) {
      wrong.push(...withinReach(await chronologyAt(n, null), { manga: n, anime: null }));
    }
    expect(wrong).toEqual([]);
  });

  test('a position before the first chapter has nothing to place', async () => {
    expect((await chronologyAt(0, null)).sagas).toEqual([]);
  });
});
