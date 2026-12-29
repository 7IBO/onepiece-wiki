/**
 * The orders a list or a crew can stand in, each made only of what the
 * reader has met: a count of the whole story would tell who will matter.
 */
import * as db from './db.ts';
import { axisPointOf, CURSOR_AXES, type ProgressCursor } from './progress.ts';

/**
 * How many chapters and episodes up to the position each entity of a type
 * appears in. Both media count: an episode alone also opens the chapters
 * it adapts. Empty for a reader with no position.
 */
export function presenceOf(type: string, cursor: ProgressCursor): ReadonlyMap<string, number> {
  const presence = new Map<string, number>();
  for (const { axis, sourceType } of CURSOR_AXES) {
    const n = cursor[axis];
    if (n === null) continue;
    for (const [id, count] of db.presenceUpTo(type, sourceType, n)) {
      presence.set(id, (presence.get(id) ?? 0) + count);
    }
  }
  return presence;
}

/** The chapter a source is; null for an episode, or for what no number places. */
export function chapterOf(source: string | null): number | null {
  const point = axisPointOf(source);
  return point !== null && point.axis === 'manga' ? point.n : null;
}

const ANIME_ONLY = 100_000;

/** Members stand in the order they came, as a reader met them; the undated ones close the list. */
export function arrivalOrder(source: string | null): number {
  const point = axisPointOf(source);
  if (point === null) return Infinity;
  // An episode's number is no chapter's: those only the anime dates come after.
  return point.axis === 'manga' ? point.n : ANIME_ONLY + point.n;
}

export function byArrival(a: number, b: number, nameA: string, nameB: string): number {
  return a === b ? nameA.localeCompare(nameB) : a - b;
}
