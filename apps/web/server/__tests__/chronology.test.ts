/**
 * The chronology on the real build artifact: what a reader sees at a
 * position, and above all what never reaches them (an arc not started,
 * the end of the arc they are in). Skipped without `/dist/onepiece.db`.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ChronologyReader, ChronologyView } from '../chronology.ts';
import type { ProgressCursor } from '../views.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');

async function chronologyAt(
  manga: number | null,
  anime: number | null,
  requested: string | null = null,
): Promise<ChronologyView> {
  const db = await import('../db.ts');
  const { gateCursor } = await import('../progress.ts');
  const { buildChronology } = await import('../chronology.ts');
  const { buildProgressPicker } = await import('../views.ts');
  const cursor: ProgressCursor = { manga, anime };
  const reader: ChronologyReader = {
    locale: 'en',
    cursor,
    gate: gateCursor(cursor, db.listAdaptations()),
    extent: { manga: db.maxOrdinal('manga-chapter'), anime: db.maxOrdinal('anime-episode') },
  };
  return buildChronology(await buildProgressPicker('en'), reader, requested);
}

const arcsOf = (view: ChronologyView): ChronologyView['sagas'][number]['arcs'] =>
  view.sagas.flatMap((saga) => saga.arcs);

describe.skipIf(!existsSync(DB_PATH))('the chronology', () => {
  test('without a position, every arc of the scale, on both axes, none under way', async () => {
    const { buildProgressPicker } = await import('../views.ts');
    const picker = await buildProgressPicker('en');
    const view = await chronologyAt(null, null);
    expect(view.axes).toEqual(['manga', 'anime']);
    expect(view.axis).toBe('manga');
    expect(view.position).toBeNull();
    const withChapters = picker.sagas.flatMap((saga) => saga.arcs)
      .filter((arc) => arc.range.manga !== null);
    expect(arcsOf(view).map((arc) => arc.id)).toEqual(withChapters.map((arc) => arc.id));
    expect(arcsOf(view).some((arc) => arc.here || arc.main.to === null)).toBe(false);
  });

  test('at chapter 1043, Wano is under way and nothing after it is sent', async () => {
    const view = await chronologyAt(1043, null);
    // A chapter alone reaches no episode: one axis.
    expect(view.axes).toEqual(['manga']);
    expect(view.position).toBe(1043);
    expect(view.scale).toBe(1043);
    const arcs = arcsOf(view);
    expect(arcs.every((arc) => arc.main.from <= 1043)).toBe(true);
    expect(arcs.every((arc) => arc.main.to === null || arc.main.to <= 1043)).toBe(true);
    const here = arcs.filter((arc) => arc.here);
    expect(here.map((arc) => arc.id)).toEqual(['arc:wano-country']);
    // Under way: where it started on both axes, never where it ends.
    expect(here[0]?.main).toEqual({ from: 909, to: null });
    expect(here[0]?.other).toEqual({ from: 890, to: null });
    expect(arcs.at(-1)?.id).toBe('arc:wano-country');
  });

  test('an episode alone follows the anime first, and reaches the chapters it adapts', async () => {
    const view = await chronologyAt(null, 500);
    expect(view.axes).toEqual(['manga', 'anime']);
    expect(view.axis).toBe('anime');
    expect(view.position).toBe(500);
    const here = arcsOf(view).find((arc) => arc.here);
    expect(here?.main.from).toBeLessThanOrEqual(500);
    expect(here?.main.to).toBeNull();
    const manga = await chronologyAt(null, 500, 'manga');
    expect(manga.axis).toBe('manga');
    expect(manga.position).not.toBeNull();
    expect(arcsOf(manga).every((arc) => arc.main.from <= (manga.position ?? 0))).toBe(true);
  });

  test('an axis the reader does not reach is never shown, whatever the address asks', async () => {
    const view = await chronologyAt(1043, null, 'anime');
    expect(view.axis).toBe('manga');
    expect((await chronologyAt(null, null, 'nonsense')).axis).toBe('manga');
  });

  test('an arc that has ended shows its whole span on both axes', async () => {
    const view = await chronologyAt(1043, null);
    const dawn = arcsOf(view).find((arc) => arc.id === 'arc:romance-dawn');
    expect(dawn?.main).toEqual({ from: 1, to: 7 });
    expect(dawn?.other).toEqual({ from: 1, to: 3 });
    expect(dawn?.href).toBe('/arcs/romance-dawn');
  });
});
