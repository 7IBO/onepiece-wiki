/**
 * The chronology on the real build artifact. The sweeps pin the rules
 * at every position, not today's figures: nothing past the reader on
 * either axis, nothing on an axis they left empty, an end shown only once
 * a later arc has begun there and, with a position, the reader is past
 * it. Skipped without `/dist/onepiece.db`.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  ChronologyArcView,
  ChronologyAxis,
  ChronologyReader,
  ChronologySpan,
  ChronologyView,
} from '../chronology.ts';
import type { ProgressCursor, ProgressPickerView } from '../views.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');

type Corpus = {
  readonly adaptations: ReturnType<typeof import('../db.ts').listAdaptations>;
  readonly extent: ChronologyReader['extent'];
};
let corpus: Corpus | null = null;

// The adaptations are read once: the sweeps build thousands of readers.
async function readerAt(manga: number | null, anime: number | null): Promise<ChronologyReader> {
  const db = await import('../db.ts');
  const { gateCursor } = await import('../progress.ts');
  corpus ??= {
    adaptations: db.listAdaptations(),
    extent: { manga: db.maxOrdinal('manga-chapter'), anime: db.maxOrdinal('anime-episode') },
  };
  const cursor: ProgressCursor = { manga, anime };
  return {
    locale: 'en',
    cursor,
    gate: gateCursor(cursor, corpus.adaptations),
    extent: corpus.extent,
  };
}

let picker: Promise<ProgressPickerView> | null = null;
async function pickerOf(): Promise<ProgressPickerView> {
  const { buildProgressPicker } = await import('../views.ts');
  picker ??= buildProgressPicker('en');
  return picker;
}

async function chronologyAt(
  manga: number | null,
  anime: number | null,
  requested: string | null = null,
  picker?: ProgressPickerView,
): Promise<ChronologyView> {
  const { buildChronology } = await import('../chronology.ts');
  return buildChronology(picker ?? await pickerOf(), await readerAt(manga, anime), requested);
}

const arcsOf = (view: ChronologyView): readonly ChronologyArcView[] =>
  view.sagas.flatMap((saga) => saga.arcs);
const arc = (view: ChronologyView, id: string): ChronologyArcView | undefined =>
  arcsOf(view).find((entry) => entry.id === id);
const otherOf = (axis: ChronologyAxis): ChronologyAxis => axis === 'manga' ? 'anime' : 'manga';

/**
 * Every rule a view must keep for a reader at `gate`, as messages. On
 * each axis: nothing once the reader left it empty, nothing past their
 * reach. An end shows exactly when a later arc has a range on that axis
 * and, with a position, the reader is past it.
 */
function broken(
  view: ChronologyView,
  reader: ChronologyReader,
  ranges: ProgressPickerView,
): string[] {
  const { gate, extent } = reader;
  const positioned = gate.manga !== null || gate.anime !== null;
  const ordered = ranges.sagas.flatMap((saga) => saga.arcs);
  const wrong: string[] = [];
  const check = (id: string, span: ChronologySpan | null, on: ChronologyAxis): void => {
    if (span === null) return;
    const index = ordered.findIndex((entry) => entry.id === id);
    const range = ordered[index]?.range[on];
    if (range === undefined || range === null) {
      wrong.push(`${id} shows ${on} it does not have`);
      return;
    }
    if (span.from !== range[0]) wrong.push(`${id} ${on} starts at ${span.from}`);
    const given = gate[on];
    const end = extent[on];
    if (positioned && given === null) wrong.push(`${id} shows ${on} the reader never gave`);
    const later = ordered.slice(index + 1).some((entry) => entry.range[on] !== null);
    if (positioned && given !== null) {
      const limit = end === null ? given : Math.min(given, end);
      if (span.from > limit) wrong.push(`${id} ${on} starts past ${limit}`);
      if ((span.to !== null) !== (later && range[1] < limit)) {
        wrong.push(`${id} ${on} ${JSON.stringify(span)} at ${limit}`);
      }
    }
    if (!positioned && (span.to !== null) !== later) {
      wrong.push(`${id} ${on} ${JSON.stringify(span)}`);
    }
    if (span.to !== null && span.to !== range[1]) wrong.push(`${id} ${on} ends at ${span.to}`);
  };
  for (const entry of arcsOf(view)) {
    check(entry.id, entry.main, view.axis);
    check(entry.id, entry.other, otherOf(view.axis));
  }
  return wrong;
}

async function sweep(manga: number | null, anime: number | null): Promise<string[]> {
  const reader = await readerAt(manga, anime);
  const ranges = await pickerOf();
  const wrong: string[] = [];
  const { chronologyAxes } = await import('../chronology.ts');
  for (const axis of chronologyAxes(reader.cursor)) {
    const view = await chronologyAt(manga, anime, axis);
    wrong.push(
      ...broken(view, reader, ranges).map((line) => `${manga}/${anime} ${view.axis}: ${line}`),
    );
  }
  return wrong;
}

describe.skipIf(!existsSync(DB_PATH))('the chronology', () => {
  test('without a position, every arc, the last one published still running', async () => {
    const full = await pickerOf();
    const view = await chronologyAt(null, null);
    expect(view.axes).toEqual(['manga', 'anime']);
    expect(view.axis).toBe('manga');
    expect(view.position).toBeNull();
    expect(view.showsOther).toBe(true);
    const withChapters = full.sagas.flatMap((saga) => saga.arcs)
      .filter((entry) => entry.range.manga !== null);
    expect(arcsOf(view).map((entry) => entry.id)).toEqual(withChapters.map((entry) => entry.id));
    expect(arcsOf(view).at(-1)?.main.to).toBeNull();
    expect(arcsOf(view).some((entry) => entry.here)).toBe(false);
    expect(await sweep(null, null)).toEqual([]);
  });

  test('at chapter 1043, Wano is under way and no episode is sent', async () => {
    const view = await chronologyAt(1043, null);
    // A chapter alone: the manga axis only, and the anime counts as zero.
    expect(view.axes).toEqual(['manga']);
    expect(view.position).toBe(1043);
    expect(view.scale).toBe(1043);
    expect(view.showsOther).toBe(false);
    expect(arcsOf(view).filter((entry) => entry.here).map((entry) => entry.id)).toEqual([
      'arc:wano-country',
    ]);
    expect(arcsOf(view).at(-1)?.id).toBe('arc:wano-country');
    expect(arc(view, 'arc:wano-country')?.main).toEqual({ from: 909, to: null });
    expect(arc(view, 'arc:romance-dawn')?.main).toEqual({ from: 1, to: 7 });
    expect(arc(view, 'arc:romance-dawn')?.href).toBe('/arcs/romance-dawn');
    expect(arcsOf(view).every((entry) => entry.other === null)).toBe(true);
  });

  test('on the last chapter of an arc, the arc is not over yet', async () => {
    const view = await chronologyAt(1057, null);
    expect(arc(view, 'arc:wano-country')?.main).toEqual({ from: 909, to: null });
    const marine = await chronologyAt(580, null);
    expect(arc(marine, 'arc:marineford')?.main).toEqual({ from: 550, to: null });
  });

  test('each axis ends an arc on its own: the last episode of an arc does not end it', async () => {
    // Past Marineford in the manga, on its last episode in the anime.
    const manga = await chronologyAt(700, 489, 'manga');
    expect(arc(manga, 'arc:marineford')?.main).toEqual({ from: 550, to: 580 });
    expect(arc(manga, 'arc:marineford')?.other).toEqual({ from: 457, to: null });
    const anime = await chronologyAt(700, 489, 'anime');
    expect(arc(anime, 'arc:marineford')?.main).toEqual({ from: 457, to: null });
  });

  test('when the manga moves on, the anime still runs the arc it left', async () => {
    // The picker as it will read once the manga starts a new arc.
    const full = await pickerOf();
    const lastSaga = full.sagas.at(-1);
    const lastArc = lastSaga?.arcs.at(-1);
    const chapters = lastArc?.range.manga;
    const episodes = lastArc?.range.anime;
    if (lastSaga === undefined || lastArc === undefined || !chapters || !episodes) {
      throw new Error('the picker has no arc with chapters and episodes to end');
    }
    const split = chapters[0] + 10;
    const later = {
      id: 'arc:next',
      name: 'Next',
      range: { manga: [split + 1, split + 20], anime: null },
    } as const;
    const moved: ProgressPickerView = {
      sagas: [...full.sagas.slice(0, -1), {
        ...lastSaga,
        arcs: [...lastSaga.arcs.slice(0, -1), {
          ...lastArc,
          range: { manga: [chapters[0], split], anime: episodes },
        }, later],
      }],
    };
    const onManga = await chronologyAt(null, null, 'manga', moved);
    expect(arc(onManga, lastArc.id)?.main).toEqual({ from: chapters[0], to: split });
    expect(arc(onManga, lastArc.id)?.other).toEqual({ from: episodes[0], to: null });
    const onAnime = await chronologyAt(null, null, 'anime', moved);
    expect(arc(onAnime, lastArc.id)?.main).toEqual({ from: episodes[0], to: null });
    expect(arc(onAnime, lastArc.id)?.other).toEqual({ from: chapters[0], to: split });
  });

  test('past an arc, its end shows even when no arc of the manga follows yet', async () => {
    // Episode 200 lies between Skypiea and the next arc of the manga.
    const view = await chronologyAt(null, 200);
    expect(arc(view, 'arc:skypiea')?.main).toEqual({ from: 153, to: 195 });
    expect(arcsOf(view).some((entry) => entry.here)).toBe(false);
    const ahead = await chronologyAt(500, 1000, 'anime');
    expect(arcsOf(ahead).at(-1)?.main.to).not.toBeNull();
  });

  test('the last arc published stays open past its last linked chapter', async () => {
    // A release imported before its arc link: the arc's range stops short.
    const full = await pickerOf();
    const lastSaga = full.sagas.at(-1);
    const lastArc = lastSaga?.arcs.at(-1);
    const chapters = lastArc?.range.manga;
    if (lastSaga === undefined || lastArc === undefined || !chapters) {
      throw new Error('the picker has no last arc with chapters');
    }
    const short: ProgressPickerView = {
      sagas: [...full.sagas.slice(0, -1), {
        ...lastSaga,
        arcs: [...lastSaga.arcs.slice(0, -1), {
          ...lastArc,
          range: { ...lastArc.range, manga: [chapters[0], chapters[1] - 1] },
        }],
      }],
    };
    const view = await chronologyAt(chapters[1], null, null, short);
    expect(arc(view, lastArc.id)?.main).toEqual({ from: chapters[0], to: null });
  });

  test('an episode alone follows the anime, the chapters cut where its episodes reach', async () => {
    const view = await chronologyAt(null, 420, 'manga');
    expect(view.axes).toEqual(['anime']);
    expect(view.axis).toBe('anime');
    expect(view.position).toBe(420);
    expect(view.showsOther).toBe(true);
    const lily = arc(view, 'arc:amazon-lily');
    expect(lily?.here).toBe(true);
    expect(lily?.main).toEqual({ from: 408, to: null });
    expect(lily?.other?.to).toBeNull();
  });

  test('with both, an arc whose chapters are not reached stays out of the anime axis', async () => {
    const view = await chronologyAt(500, 1000, 'anime');
    expect(view.axes).toEqual(['manga', 'anime']);
    expect(view.axis).toBe('anime');
    expect(arc(view, 'arc:dressrosa')).toBeUndefined();
    expect(arc(view, 'arc:wano-country')).toBeUndefined();
  });

  test('an axis the reader did not give is never shown, whatever the address asks', async () => {
    expect((await chronologyAt(1043, null, 'anime')).axis).toBe('manga');
    expect((await chronologyAt(null, null, 'nonsense')).axis).toBe('manga');
  });

  test('every chapter alone, every episode alone: every rule holds', async () => {
    const { maxOrdinal } = await import('../db.ts');
    const chapters = maxOrdinal('manga-chapter') ?? 0;
    const episodes = maxOrdinal('anime-episode') ?? 0;
    const wrong: string[] = [];
    for (let n = 1; n <= chapters; n += 1) wrong.push(...await sweep(n, null));
    for (let n = 1; n <= episodes; n += 1) wrong.push(...await sweep(null, n));
    expect(wrong.slice(0, 10)).toEqual([]);
  }, 30_000);

  test('both positions, every fiftieth of each: every rule holds', async () => {
    const { maxOrdinal } = await import('../db.ts');
    const chapters = maxOrdinal('manga-chapter') ?? 0;
    const episodes = maxOrdinal('anime-episode') ?? 0;
    const wrong: string[] = [];
    for (let ch = 1; ch <= chapters + 49; ch += 50) {
      for (let ep = 1; ep <= episodes + 49; ep += 50) {
        wrong.push(...await sweep(Math.min(ch, chapters), Math.min(ep, episodes)));
      }
    }
    expect(wrong.slice(0, 10)).toEqual([]);
  }, 30_000);

  test('a position before the first chapter has nothing to place', async () => {
    expect((await chronologyAt(0, null)).sagas).toEqual([]);
  });
});
