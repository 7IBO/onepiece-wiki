/**
 * The chronology: every arc in its place on the axis the reader follows,
 * up to their position. It cuts the picker's scale of arcs (views.ts,
 * built from the corpus) the way every page is cut: an arc appears once
 * its page is open to the reader, an arc is over only once a later one
 * has begun (the last one shown, or published, never is), and an arc
 * not over shows where it started, never where it ends. Names are
 * resolved at the reader's position. Nothing past it leaves here.
 */
import { getCatalogue } from './catalogue.ts';
// Namespace import: see the note in `views.ts`.
import * as db from './db.ts';
import { isEntityIdVisible } from './entry.ts';
import { cursorActive, type ProgressCursor } from './progress.ts';
import {
  type Locale,
  type ProgressArcView,
  type ProgressPickerView,
  resolveEntityName,
} from './views.ts';

export type ChronologyAxis = keyof ProgressCursor;

/** A stretch of chapters or episodes; `to` is null while the arc is not over. */
export type ChronologySpan = {
  readonly from: number;
  readonly to: number | null;
};

export type ChronologyArcView = {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  /** On the axis followed. */
  readonly main: ChronologySpan;
  /** On the other axis; null when the arc has none there, or none the reader has reached. */
  readonly other: ChronologySpan | null;
  /** The arc that holds the reader's position. */
  readonly here: boolean;
};

export type ChronologySagaView = {
  readonly id: string;
  readonly name: string;
  readonly href: string | null;
  readonly arcs: readonly ChronologyArcView[];
};

export type ChronologyView = {
  readonly axis: ChronologyAxis;
  /** The axes the page can follow: both without a position, else those the reader gave. */
  readonly axes: readonly ChronologyAxis[];
  /** The last chapter or episode reached on the axis; null without a position. */
  readonly position: number | null;
  /** The end of the scale the arcs are drawn on: the position, else the last one released. */
  readonly scale: number;
  readonly sagas: readonly ChronologySagaView[];
};

export type ChronologyReader = {
  readonly locale: Locale;
  /** The position as the reader gave it: it picks the axes. */
  readonly cursor: ProgressCursor;
  /** The position facts are gated by. */
  readonly gate: ProgressCursor;
  readonly extent: ProgressCursor;
};

const AXES: readonly ChronologyAxis[] = ['manga', 'anime'];

function otherAxis(axis: ChronologyAxis): ChronologyAxis {
  return axis === 'manga' ? 'anime' : 'manga';
}

/**
 * The axes offered: those the reader gave. An episode alone also reaches
 * the chapters it adapts, but a manga axis would then speak of chapters
 * the reader never read; the anime axis already names them.
 */
export function chronologyAxes(cursor: ProgressCursor): readonly ChronologyAxis[] {
  if (!cursorActive(cursor)) return AXES;
  return AXES.filter((axis) => cursor[axis] !== null);
}

/** The axis asked for when the page offers it, else the first offered. */
export function chronologyAxis(
  requested: string | null,
  axes: readonly ChronologyAxis[],
): ChronologyAxis {
  return axes.find((axis) => axis === requested) ?? axes[0] ?? 'manga';
}

/**
 * A span as the reader may see it. `over` says the arc has ended for
 * them; `reached` is their position on this axis, null when they gave
 * none there: the whole span of an arc that is over is then shown, as
 * the arc's own page shows it.
 */
function spanFor(
  range: readonly [number, number] | null,
  over: boolean,
  positioned: boolean,
  reached: number | null,
): ChronologySpan | null {
  if (range === null) return null;
  if (positioned && reached !== null && range[0] > reached) return null;
  const ends = over && (reached === null || range[1] <= reached);
  return { from: range[0], to: ends ? range[1] : null };
}

export async function buildChronology(
  picker: ProgressPickerView,
  reader: ChronologyReader,
  requested: string | null,
): Promise<ChronologyView> {
  const cat = await getCatalogue();
  const { gate, locale } = reader;
  const positioned = cursorActive(gate);
  const axes = chronologyAxes(reader.cursor);
  const axis = chronologyAxis(requested, axes);
  const other = otherAxis(axis);
  const extent = reader.extent[axis];
  const given = positioned ? gate[axis] : null;
  // A hand-written cookie past the last release draws no longer scale.
  const position = given === null || extent === null ? given : Math.min(given, extent);

  const opened = (arc: ProgressArcView): boolean => {
    const range = arc.range[axis];
    if (range === null) return false;
    if (position !== null && range[0] > position) return false;
    return !positioned || isEntityIdVisible(arc.id, gate);
  };
  const shown = picker.sagas.map((saga) => ({ saga, arcs: saga.arcs.filter(opened) }))
    .filter((entry) => entry.arcs.length > 0);
  const last = shown.at(-1)?.arcs.at(-1)?.id ?? null;

  // The arc that holds the position, the first in reading order, as the
  // header names it (`arcAt`); none when that arc's page is not open yet.
  const here = position === null
    ? null
    : shown.flatMap((entry) => entry.arcs).find((arc) => {
      const range = arc.range[axis];
      return range !== null && range[0] <= position && position <= range[1];
    })?.id ?? null;

  const page = (id: string): { readonly name: string; readonly href: string; } | null => {
    const row = db.getEntityById(id);
    if (row === null) return null;
    const segment = cat.entityTypes.get(row.type)?.url_segment ?? row.type;
    return { name: resolveEntityName(row, cat, locale, gate), href: `/${segment}/${row.slug}` };
  };

  const sagas: ChronologySagaView[] = [];
  for (const { saga, arcs } of shown) {
    const sagaPage = page(saga.id);
    if (sagaPage === null) continue;
    const views: ChronologyArcView[] = [];
    for (const arc of arcs) {
      const arcPage = page(arc.id);
      // Over once a later arc has begun: the last one shown never is.
      const main = spanFor(arc.range[axis], arc.id !== last, positioned, position);
      if (arcPage === null || main === null) continue;
      views.push({
        id: arc.id,
        ...arcPage,
        main,
        other: spanFor(arc.range[other], main.to !== null, positioned, gate[other]),
        here: arc.id === here,
      });
    }
    if (views.length === 0) continue;
    sagas.push({
      id: saga.id,
      name: sagaPage.name,
      href: isEntityIdVisible(saga.id, gate) ? sagaPage.href : null,
      arcs: views,
    });
  }

  return { axis, axes, position, scale: Math.max(1, position ?? extent ?? 1), sagas };
}
