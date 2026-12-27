/**
 * The chronology: every arc in its place on the axis the reader follows,
 * up to their position. It cuts the picker's scale of arcs (views.ts,
 * built from the corpus) the way every page is cut: an arc appears once
 * its first chapter or episode is reached, an arc still under way shows
 * where it started and never where it ends, and names are resolved at
 * the reader's position. What is past the position never leaves here.
 */
import { getCatalogue } from './catalogue.ts';
// Namespace import: see the note in `views.ts`.
import * as db from './db.ts';
import { isEntityIdVisible } from './entry.ts';
import { cursorActive, type ProgressCursor } from './progress.ts';
import type { Locale, ProgressArcView, ProgressPickerView } from './views.ts';

export type ChronologyAxis = keyof ProgressCursor;

/** A stretch of chapters or episodes; `to` is null while the reader is inside it. */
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
  /** On the other axis, cut the same way; null when the arc has no source there. */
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
  /** The axes the page can follow: both without a position, else those the reader reaches. */
  readonly axes: readonly ChronologyAxis[];
  /** The last chapter or episode reached on the axis; null without a position. */
  readonly position: number | null;
  /** The end of the scale the arcs are drawn on: the position, else the last one released. */
  readonly scale: number;
  readonly sagas: readonly ChronologySagaView[];
};

export type ChronologyReader = {
  readonly locale: Locale;
  /** The position as the reader gave it: it picks the axis shown first. */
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
 * The axes offered. A reader who gave a chapter alone reaches no episode
 * (the gate never infers the anime from the manga), so their page has
 * one axis; an episode alone also reaches the chapters it adapts.
 */
export function chronologyAxes(gate: ProgressCursor): readonly ChronologyAxis[] {
  if (!cursorActive(gate)) return AXES;
  return AXES.filter((axis) => gate[axis] !== null);
}

/** The axis asked for when the page offers it, else the one the reader gave first. */
export function chronologyAxis(
  requested: string | null,
  cursor: ProgressCursor,
  axes: readonly ChronologyAxis[],
): ChronologyAxis {
  const offered = axes.find((axis) => axis === requested);
  if (offered !== undefined) return offered;
  const given = AXES.find((axis) => cursor[axis] !== null && axes.includes(axis));
  return given ?? axes[0] ?? 'manga';
}

function cut(
  range: readonly [number, number] | null,
  position: number | null,
  open: boolean,
): ChronologySpan | null {
  if (range === null) return null;
  const ends = !open && (position === null || range[1] <= position);
  return { from: range[0], to: ends ? range[1] : null };
}

function slugOf(id: string): string {
  return db.getEntityById(id)?.slug ?? id.slice(id.indexOf(':') + 1);
}

export async function buildChronology(
  picker: ProgressPickerView,
  reader: ChronologyReader,
  requested: string | null,
): Promise<ChronologyView> {
  const cat = await getCatalogue();
  const segmentOf = (id: string): string => {
    const type = id.slice(0, id.indexOf(':'));
    return cat.entityTypes.get(type)?.url_segment ?? type;
  };
  const { gate, locale } = reader;
  const positioned = cursorActive(gate);
  const axes = chronologyAxes(gate);
  const axis = chronologyAxis(requested, reader.cursor, axes);
  const position = positioned ? gate[axis] : null;

  const opened = (arc: ProgressArcView): boolean => {
    const range = arc.range[axis];
    if (range === null) return false;
    if (position !== null && range[0] > position) return false;
    return !positioned || isEntityIdVisible(arc.id, gate);
  };
  const shown = picker.sagas.map((saga) => ({ saga, arcs: saga.arcs.filter(opened) }))
    .filter((entry) => entry.arcs.length > 0);

  // The arc that holds the position, the first in reading order: the
  // one the header names (`arcAt`, src/lib/arcs.ts).
  const here = position === null ? null : shown.flatMap((entry) => entry.arcs).find((arc) => {
    const range = arc.range[axis];
    return range !== null && range[0] <= position && position <= range[1];
  })?.id ?? null;

  const sagas = shown.map(({ saga, arcs }): ChronologySagaView => ({
    id: saga.id,
    name: db.displayNameAtCursor(saga.id, gate, locale) ?? saga.name,
    href: isEntityIdVisible(saga.id, gate) ? `/${segmentOf(saga.id)}/${slugOf(saga.id)}` : null,
    arcs: arcs.map((arc): ChronologyArcView => {
      const main = cut(arc.range[axis], position, false) ?? { from: 0, to: null };
      return {
        id: arc.id,
        name: db.displayNameAtCursor(arc.id, gate, locale) ?? arc.name,
        href: `/${segmentOf(arc.id)}/${slugOf(arc.id)}`,
        main,
        other: cut(arc.range[otherAxis(axis)], null, main.to === null),
        here: arc.id === here,
      };
    }),
  }));

  const lastEnd = Math.max(
    1,
    ...picker.sagas.flatMap((saga) => saga.arcs.map((arc) => arc.range[axis]?.[1] ?? 1)),
  );
  return { axis, axes, position, scale: position ?? reader.extent[axis] ?? lastEnd, sagas };
}
