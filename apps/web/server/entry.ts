/**
 * Where an entity enters the story, and whether the reader has met it.
 * Pages, lists, links and the search ask the same questions here, so
 * they never disagree (WEB_APP.md, spoiler gating). The base is read
 * only: what is derived from it is kept for the life of the process.
 */
// Namespace import: see the note in `views.ts`.
import * as db from './db.ts';
import {
  type AxisPoint,
  axisPointOf,
  CURSOR_AXES,
  cursorActive,
  isSourceVisible,
  type ProgressCursor,
} from './progress.ts';

// The base is rebuilt at each deploy, never at runtime: where each
// entity enters the story is read once per process.
const entriesById = new Map<string, string | null>();
let linkedEntries: ReadonlyMap<string, string> | null = null;

type Tally = Map<keyof ProgressCursor, { source: string; n: number; count: number; }>;

function tallyPoint(
  into: Map<string, Tally>,
  target: string,
  source: string,
  point: AxisPoint,
): void {
  const tally: Tally = into.get(target) ?? new Map();
  into.set(target, tally);
  const current = tally.get(point.axis);
  if (current === undefined) tally.set(point.axis, { source, n: point.n, count: 1 });
  else {
    current.count += 1;
    if (point.n < current.n) Object.assign(current, { source, n: point.n });
  }
}

/** The medium with the most links wins, the manga on a tie: the rule of the build (ADR-122). */
function earliestOfTally(tally: Tally): string | null {
  let best: { source: string; count: number; } | null = null;
  for (const { axis } of CURSOR_AXES) {
    const entry = tally.get(axis);
    if (entry !== undefined && (best === null || entry.count > best.count)) best = entry;
  }
  return best?.source ?? null;
}

/**
 * For every entity, the earliest chapter or episode linked to it (a
 * volume by its chapters, a character first seen in a databook by the
 * chapters that feature it); failing that, the earliest first
 * appearance of the pages linked to it (a saga by its arcs).
 */
function linkedEntryMap(): ReadonlyMap<string, string> {
  if (linkedEntries !== null) return linkedEntries;
  const direct = new Map<string, Tally>();
  const through = new Map<string, Tally>();
  for (const link of db.listAnchorLinks()) {
    const own = axisPointOf(link.source);
    if (own !== null) {
      tallyPoint(direct, link.target, link.source, own);
      continue;
    }
    const first = axisPointOf(link.source_first);
    if (first !== null && link.source_first !== null) {
      tallyPoint(through, link.target, link.source_first, first);
    }
  }
  const out = new Map<string, string>();
  for (const [target, tally] of through) {
    const source = earliestOfTally(tally);
    if (source !== null) out.set(target, source);
  }
  for (const [target, tally] of direct) {
    const source = earliestOfTally(tally);
    if (source !== null) out.set(target, source);
  }
  linkedEntries = out;
  return out;
}

/**
 * Where an entity enters the story on the manga or the anime: its own
 * first appearance when the data dates it there; else what it is linked
 * to says (`linkedEntryMap`), for it or for the page it first appears
 * in (an SBS by its volume's chapters). Null for a chapter or an
 * episode, which is its own gate, and for a page nothing dates.
 */
export function entryFor(id: string, first: string | null): string | null {
  if (axisPointOf(id) !== null) return null;
  if (axisPointOf(first) !== null) return first;
  const linked = linkedEntryMap();
  return linked.get(id) ?? (first === null ? null : linked.get(first) ?? null);
}

/**
 * The same, by id. A link to a page the reader has not met yet is
 * withheld like the page: « took part in the Nika reveal » is the
 * spoiler, whatever the date of the link itself.
 */
export function entryOf(id: string): string | null {
  const known = entriesById.get(id);
  if (known !== undefined) return known;
  const found = entryFor(id, db.getEntityById(id)?.first_appearance_source ?? null);
  entriesById.set(id, found);
  return found;
}

/**
 * Can the reader see this entity AT ALL?
 *
 * Two anchors, and they are different questions: the entity may BE a
 * source beyond the cursor (a chapter you have not reached), or it may
 * only EXIST from a source beyond it (a character introduced later).
 * Either one hides it.
 *
 * Extracted because three surfaces have to agree — the entity page,
 * the type listing and the home counts. They did not: the page gated
 * correctly while the listing rendered 1093 neutral tiles past the
 * reader's position and the home page announced how many chapters
 * exist. `design/v2` forbids exactly that (« aucun compteur d'absence,
 * aucune tuile pointillée, aucune barre grisée au-delà de la
 * position »), so the rule is now written ONCE.
 */
export function isEntityVisible(
  row: { readonly id: string; readonly first_appearance_source: string | null; },
  cursor: ProgressCursor,
): boolean {
  if (!isSourceVisible(row.id, cursor)) return false;
  if (!isSourceVisible(row.first_appearance_source, cursor)) return false;
  // A volume, a saga, an SBS: dated by what they hold (`entryFor`).
  return !cursorActive(cursor)
    || isSourceVisible(entryFor(row.id, row.first_appearance_source), cursor);
}

/** Whether the reader has met this page: the search's last word on a hit. */
export function isEntityIdVisible(id: string, cursor: ProgressCursor): boolean {
  if (!cursorActive(cursor)) return true;
  const row = db.getEntityById(id);
  return row === null || isEntityVisible(row, cursor);
}
