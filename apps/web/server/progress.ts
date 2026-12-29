/**
 * Spoiler-gating primitives (WEB_APP.md § "Spoiler gating"). The
 * reader's progression is a per-axis cursor stored in the
 * `web_progress` cookie as JSON (`{"manga": 1044, "anime": 1071}`).
 * Absent cookie = no filtering (wiki default).
 *
 * Visibility rule: a source anchor `manga-chapter:N` /
 * `anime-episode:N` with numeric N is visible iff N <= the matching
 * cursor axis. Other anchors (film, sbs…) pass here; a sensitive
 * value is gated further where they enter the story (`entry.ts`).
 *
 * **An axis the reader left EMPTY counts as zero, as soon as they set
 * another one.** Declaring a position is declaring your whole
 * position: a reader who says « manga chapter 100 » and nothing about
 * the anime has not told us where they are in the anime, and the old
 * rule answered that by showing them everything — episode 1071's title
 * is « Luffy's Peak - Attained! Gear 5 », handed to someone at chapter
 * 100. That is the one promise this site makes, failing in the most
 * visible way possible.
 *
 * A reader who has set NOTHING is a different case and keeps the wiki
 * default: nothing is filtered, because they have not asked to be
 * protected and an empty site would be the wrong welcome.
 *
 * The axis ids are a presentation-layer binding to well-known source
 * types (ADR-091): unknown types degrade to "visible".
 */

export type ProgressCursor = {
  readonly manga: number | null;
  readonly anime: number | null;
};

/**
 * The cursor a page is drawn at for a reader who gave no position
 * (`loadFiche`): what nothing dates stays shown to them, on the page as
 * in the lists (ADR-142), but a sensitive value on a dated page (ADR-143).
 * Kept apart from `ProgressCursor`, whose keys are its axes.
 */
export type UnpositionedCursor = ProgressCursor & { readonly unpositioned: true; };

export function isUnpositioned(cursor: ProgressCursor): boolean {
  return 'unpositioned' in cursor && cursor.unpositioned === true;
}

/** Whether a page nothing dates is drawn for such a reader: it reaches no chapter or episode. */
export function isBeforeEverything(cursor: ProgressCursor): boolean {
  return isUnpositioned(cursor) && cursor.manga === 0 && cursor.anime === 0;
}

export const EMPTY_CURSOR: ProgressCursor = { manga: null, anime: null };

/**
 * The cursor axes, each bound to the SOURCE ENTITY TYPE whose ordinals
 * it counts (a presentation binding, ADR-091 — a source type absent
 * from this list is simply unfilterable, hence visible).
 *
 * This is the single declaration of the binding: the lookup below is
 * derived from it, and so is the search index's SQL gate predicate
 * (`server/search-sql.ts`), so adding an axis never means editing a
 * hand-written SQL string.
 */
export const CURSOR_AXES: readonly {
  readonly axis: keyof ProgressCursor;
  readonly sourceType: string;
}[] = [
  { axis: 'manga', sourceType: 'manga-chapter' },
  { axis: 'anime', sourceType: 'anime-episode' },
];

/** Source entity types bound to cursor axes (presentation binding). */
const AXIS_BY_SOURCE_TYPE: Readonly<Record<string, keyof ProgressCursor>> = Object.fromEntries(
  CURSOR_AXES.map((entry) => [entry.sourceType, entry.axis]),
);

function toChapterNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const n = Math.floor(value);
  return n >= 0 ? n : null;
}

/** True when at least one axis is set — i.e. filtering applies. */
export function cursorActive(cursor: ProgressCursor): boolean {
  return cursor.manga !== null || cursor.anime !== null;
}

/**
 * Parse the raw `web_progress` cookie value. Tolerant by design: any
 * malformed payload yields the empty cursor (no filtering) rather
 * than an error — a bad cookie must never take the site down.
 */
export function parseProgressCookie(raw: string | null | undefined): ProgressCursor {
  if (raw === null || raw === undefined || raw === '') return EMPTY_CURSOR;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // Not URI-encoded — use as-is.
  }
  try {
    const parsed: unknown = JSON.parse(decoded);
    if (parsed === null || typeof parsed !== 'object') return EMPTY_CURSOR;
    const record = parsed as Record<string, unknown>;
    return {
      manga: toChapterNumber(record['manga']),
      anime: toChapterNumber(record['anime']),
    };
  } catch {
    return EMPTY_CURSOR;
  }
}

/**
 * Is a relation's END (`until` anchor) knowledge the reader has?
 * Spoiler rule for memberships (WEB_APP.md): a departure anchored
 * beyond the cursor must render as if it never happened — the member
 * shows as CURRENT until the reader reaches the departure source.
 * `null` until = the relation never ended. No cursor = wiki default,
 * everything (including departures) is visible.
 */
export function isDepartureVisible(
  untilSource: string | null,
  cursor: ProgressCursor,
): boolean {
  return untilSource !== null && isSourceVisible(untilSource, cursor);
}

type Payload = Readonly<Record<string, unknown>>;

/** Statuses that say, on their own, that the value will turn out false. */
const FALSE_VALUE_STATUSES = new Set(['believed_by_world', 'believed_by_characters', 'retconned']);
/** Fields that say the same whatever the status. */
const TRUTH_FIELDS = ['actual_value', 'actual_value_key', 'superseded_by'];
/** Statuses of an entry that settles an earlier one. */
const REVEALING_STATUSES = new Set(['confirmed', 'revealed_to_reader']);

/**
 * Does the status, or a field beside the value, tell a reader who has
 * not reached the reveal that there is one? Such an entry then goes out
 * as a plain value, without its status or any qualifier.
 */
export function givesAwayReveal(status: string, payload: Payload | null): boolean {
  return FALSE_VALUE_STATUSES.has(status)
    || TRUTH_FIELDS.some((field) => (payload?.[field] ?? null) !== null);
}

type Entry = {
  readonly value: Payload;
  readonly epistemic_status: string;
  readonly entry_index: number;
};

/**
 * Do the entries the reader can see hold the truth of this one? The
 * value that replaces a retconned one may be listed before it; any
 * other reveal comes later, and holds the truth or settles the matter.
 */
export function isRevealed(entry: Entry, visible: readonly Entry[]): boolean {
  // A value can be a list: compared by content.
  const holds = (other: Entry, truth: unknown): boolean =>
    [other.value['value'], other.value['value_key']]
      .some((value) => JSON.stringify(value) === JSON.stringify(truth));
  const replacement = entry.value['superseded_by'] ?? null;
  if (replacement !== null) return visible.some((other) => holds(other, replacement));
  const truth = entry.value['actual_value'] ?? entry.value['actual_value_key'] ?? null;
  return visible.some((other) =>
    other.entry_index > entry.entry_index
    && (truth === null || holds(other, truth) || REVEALING_STATUSES.has(other.epistemic_status))
  );
}

/** A link's truth is known at its `revealed_since`, else at its end. */
export function isLinkRevealed(
  payload: Payload | null,
  untilSource: string | null,
  cursor: ProgressCursor,
): boolean {
  const raw = payload?.['revealed_since'];
  const revealed: unknown = Array.isArray(raw) ? raw[0] : raw;
  return isDepartureVisible(typeof revealed === 'string' ? revealed : untilSource, cursor);
}

/**
 * Is a source anchor (`manga-chapter:1044`, `anime-episode:12`, …)
 * within the reader's progression? `null`/`undefined` anchors are
 * always visible (no `since` = timeless value).
 */
export function isSourceVisible(
  sourceId: string | null | undefined,
  cursor: ProgressCursor,
): boolean {
  if (sourceId === null || sourceId === undefined) return true;
  const colon = sourceId.indexOf(':');
  if (colon === -1) return true;
  const axis = AXIS_BY_SOURCE_TYPE[sourceId.slice(0, colon)];
  if (axis === undefined) return true;
  const limit = cursor[axis];
  // Axe vide : invisible dès qu'une position est déclarée ailleurs,
  // visible tant qu'aucune ne l'est.
  if (limit === null) return !cursorActive(cursor);
  const rest = sourceId.slice(colon + 1);
  if (!/^\d+$/.test(rest)) return true;
  return Number(rest) <= limit;
}

/**
 * The chapter a reader who gave only an episode has reached: the
 * furthest of the chapters that episode and the ones before it mostly
 * adapt. Each episode counts for the middle of its chapters (the lower
 * one of an even count), not their end, so one stray link (a flashback, an import error) cannot carry an
 * anime watcher hundreds of chapters ahead; the cost is that the last
 * chapter or two seen may still be hidden. `rows` is in episode order;
 * null when no episode up to `episode` adapts a chapter.
 */
export function mangaReachedAt(
  episode: number,
  rows: readonly { readonly episode: number; readonly chapter: number; }[],
): number | null {
  let reached: number | null = null;
  let start = 0;
  while (start < rows.length) {
    const at = rows[start]?.episode ?? Number.POSITIVE_INFINITY;
    if (at > episode) break;
    let end = start;
    while (end < rows.length && rows[end]?.episode === at) end++;
    const chapters = rows.slice(start, end).map((row) => row.chapter).sort((a, b) => a - b);
    const middle = chapters[Math.floor((chapters.length - 1) / 2)];
    if (middle !== undefined && (reached === null || middle > reached)) reached = middle;
    start = end;
  }
  return reached;
}

/**
 * The cursor facts are gated by: the reader's own, with the manga axis
 * filled from the anime when only the anime was given. A manga reader
 * keeps an empty anime axis: an episode adds facts the chapters do not
 * hold, so none is assumed seen.
 */
export function gateCursor(
  cursor: ProgressCursor,
  rows: readonly { readonly episode: number; readonly chapter: number; }[],
): ProgressCursor {
  if (cursor.manga !== null || cursor.anime === null) return cursor;
  return { manga: mangaReachedAt(cursor.anime, rows), anime: cursor.anime };
}

/** A place on one axis: chapter 977, episode 12. */
export type AxisPoint = { readonly axis: keyof ProgressCursor; readonly n: number; };

/** The axis point a source id names (`manga-chapter:977`), or null for any other source. */
export function axisPointOf(sourceId: string | null | undefined): AxisPoint | null {
  if (sourceId === null || sourceId === undefined) return null;
  const colon = sourceId.indexOf(':');
  if (colon === -1) return null;
  const axis = AXIS_BY_SOURCE_TYPE[sourceId.slice(0, colon)];
  const rest = sourceId.slice(colon + 1);
  if (axis === undefined || !/^\d+$/.test(rest)) return null;
  return { axis, n: Number(rest) };
}

/** The earliest of these points, a chapter before an episode: the manga is the reference. */
export function earliestPoint(points: readonly (AxisPoint | null)[]): AxisPoint | null {
  let best: AxisPoint | null = null;
  for (const point of points) {
    if (point === null) continue;
    if (
      best === null
      || (point.axis === 'manga' && best.axis !== 'manga')
      || (point.axis === best.axis && point.n < best.n)
    ) best = point;
  }
  return best;
}

/** The cursor that stands exactly at a point. */
export function cursorAtPoint(point: AxisPoint): ProgressCursor {
  return {
    manga: point.axis === 'manga' ? point.n : null,
    anime: point.axis === 'anime' ? point.n : null,
  };
}
