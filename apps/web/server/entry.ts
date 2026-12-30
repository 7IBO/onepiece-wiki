/**
 * Where an entity enters the story, and whether the reader has met it.
 * Pages, lists, links and the search ask the same questions here, so
 * they never disagree (WEB_APP.md, spoiler gating). The base is read
 * only: what is derived from it is kept while the artifact is the same.
 */
// Namespace import: see the note in `views.ts`.
import * as db from './db.ts';
import {
  type AxisPoint,
  axisPointOf,
  CURSOR_AXES,
  cursorActive,
  isBeforeEverything,
  isDepartureVisible,
  isSourceVisible,
  isUnpositioned,
  mangaReachedAt,
  type ProgressCursor,
} from './progress.ts';

type LinkedEntries = {
  /** Dated by a chapter or an episode linked to it. */
  readonly direct: ReadonlyMap<string, string>;
  /** Dated by the first appearance of a page linked to it. */
  readonly through: ReadonlyMap<string, string>;
};

// Keyed on the artifact's path, like `db.ts`'s statements: the tests
// point some suites at a copy. Finding the path walks the disk, and the
// checks below ask for it on every link: what decides it is read first.
let memoKey: string | null = null;
let memoPath: string | null = null;
const entriesById = new Map<string, string | null>();
const knownById = new Map<string, string | null>();
let linkedEntries: LinkedEntries | null = null;
let adaptations: readonly db.AdaptationRow[] | null = null;
let lastPoints:
  | readonly { readonly axis: keyof ProgressCursor; readonly n: number | null; }[]
  | null = null;
let gateKeys: ReadonlyMap<string, db.GateKeyRow> | null = null;

function memoFresh(): void {
  const key = `${process.env['ONEPIECE_DB_PATH'] ?? ''}\n${process.cwd()}`;
  if (key === memoKey) return;
  memoKey = key;
  const path = db.resolveDbPath();
  if (path === memoPath) return;
  memoPath = path;
  entriesById.clear();
  knownById.clear();
  linkedEntries = null;
  adaptations = null;
  lastPoints = null;
  gateKeys = null;
}

type Tally = Map<keyof ProgressCursor, string>;

function tallyPoint(
  into: Map<string, Tally>,
  target: string,
  source: string,
  point: AxisPoint,
): void {
  const tally: Tally = into.get(target) ?? new Map();
  into.set(target, tally);
  const current = axisPointOf(tally.get(point.axis) ?? null);
  if (current === null || point.n < current.n) tally.set(point.axis, source);
}

/**
 * The manga whenever a chapter is linked, else the anime. An anime
 * reader is gated on the manga too (`gateCursor`), but a manga reader
 * never reaches an episode: a page dated by one would stay hidden from
 * them for good, whatever the number of chapters that feature it.
 */
function earliestOfTally(tally: Tally): string | null {
  for (const { axis } of CURSOR_AXES) {
    const source = tally.get(axis);
    if (source !== undefined) return source;
  }
  return null;
}

function settle(tallies: Map<string, Tally>): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  for (const [target, tally] of tallies) {
    const source = earliestOfTally(tally);
    if (source !== null) out.set(target, source);
  }
  return out;
}

/**
 * For every entity, the earliest chapter or episode linked to it (a
 * volume by its chapters, a character first seen in a databook by the
 * chapters that feature it), and apart, the earliest first appearance
 * of the pages linked to it (a saga by its arcs, a fruit by its user).
 */
function linkedEntryMaps(): LinkedEntries {
  memoFresh();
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
  linkedEntries = { direct: settle(direct), through: settle(through) };
  return linkedEntries;
}

/**
 * Where an entity enters the story on the manga or the anime, from the
 * surest clue to the loosest: its own first appearance when the data
 * dates it there; a chapter or an episode linked to it; the entry of
 * the page it first appears in (an SBS, a databook); the first
 * appearance of the pages linked to it. Null for a chapter or an
 * episode, which is its own gate, and for a page nothing dates.
 */
export function entryFor(id: string, first: string | null): string | null {
  if (axisPointOf(id) !== null) return null;
  if (axisPointOf(first) !== null) return first;
  const { direct, through } = linkedEntryMaps();
  return direct.get(id)
    ?? (first === null || first === id ? null : entryOf(first))
    ?? through.get(id)
    ?? null;
}

/**
 * The same, by id. A link to a page the reader has not met yet is
 * withheld like the page: « took part in the Nika reveal » is the
 * spoiler, whatever the date of the link itself.
 */
export function entryOf(id: string): string | null {
  memoFresh();
  const known = entriesById.get(id);
  if (known !== undefined) return known;
  // Set before the walk: a page first seen in a page first seen in it
  // ends there instead of looping.
  entriesById.set(id, null);
  const found = entryFor(id, gateKeyOf(id)?.first_appearance_source ?? null);
  entriesById.set(id, found);
  return found;
}

/** An entity's id, type and first appearance, without its JSON: kept per artifact. */
function gateKeyOf(id: string): db.GateKeyRow | undefined {
  memoFresh();
  gateKeys ??= new Map(db.listGateKeys().map((row) => [row.id, row]));
  return gateKeys.get(id);
}

/**
 * Can the reader see this entity AT ALL? The entity may BE a source
 * beyond the cursor (a chapter not reached), or only EXIST from one (a
 * character introduced later): either hides it.
 *
 * Written once because the page, the listings, the sequence and the
 * home counts must agree: they once did not, and a listing showed 1093
 * tiles past the reader's position. Nothing beyond the position is
 * announced, not even as a count (docs/WEB_APP.md, spoiler gating).
 */
export function isEntityVisible(row: db.GateKeyRow, cursor: ProgressCursor): boolean {
  if (!cursorActive(cursor)) return true;
  if (!isSourceVisible(row.id, cursor)) return false;
  if (!isSourceVisible(row.first_appearance_source, cursor)) return false;
  // A chapter or an episode is its own gate, passed above; a volume, a
  // saga, an SBS are dated by what they hold (`entryFor`).
  if (axisPointOf(row.id) !== null) return true;
  const entry = entryOf(row.id);
  if (entry !== null) return isSourceVisible(entry, cursor);
  return !tellsTheStory(row.type) || isUnpositioned(cursor) || atTheEnd(cursor);
}

/**
 * Whether a value of a property the schema marks `spoiler_sensitive` (a
 * status, a bounty) shows at the position. Dated by a chapter or an
 * episode, it shows from there; by another source (an SBS, a databook
 * card), once the story holds all that source covers (`knownFrom`); by
 * nothing, or by a source nothing places, only at the end of the base
 * (ADR-143), and on a page nothing dates drawn for a reader with no
 * position, as the lists show it. Not on a dated page drawn for them: it
 * stops at its first chapter, and such a value may come after it.
 */
export function isSensitiveValueOpen(since: string | null, cursor: ProgressCursor): boolean {
  if (!cursorActive(cursor)) return true;
  if (!isSourceVisible(since, cursor)) return false;
  if (since !== null && axisPointOf(since) !== null) return true;
  const known = since === null ? null : knownFrom(since);
  if (known !== null) return isSourceVisible(known, cursor);
  return atTheEnd(cursor) || isBeforeEverything(cursor);
}

/**
 * The last chapter (else episode) a source off the axes, or the page it
 * appears in, holds: an SBS is printed with its volume, after the
 * volume's last chapter, not its first. Null when nothing links it to
 * the story (a databook card). Kept per artifact.
 */
function knownFrom(source: string): string | null {
  memoFresh();
  const kept = knownById.get(source);
  if (kept !== undefined) return kept;
  let found: string | null = null;
  for (const page of [source, gateKeyOf(source)?.first_appearance_source ?? null]) {
    if (page === null || found !== null) continue;
    const points = db.listRelationsFrom(page).flatMap((edge) => {
      const at = axisPointOf(edge.target_entity_id);
      return at === null ? [] : [{ id: edge.target_entity_id, at }];
    });
    const axis = points.some((point) => point.at.axis === 'manga') ? 'manga' : 'anime';
    let best: (typeof points)[number] | null = null;
    for (const point of points) {
      if (point.at.axis === axis && (best === null || point.at.n > best.at.n)) best = point;
    }
    found = best?.id ?? null;
  }
  knownById.set(source, found);
  return found;
}

/**
 * A page of the story that nothing dates (the fruit of a film, a crew no
 * chapter names) may come after the position: once one is given, it shows
 * only to a reader at the last chapter and the last episode, and before
 * that in no list, search, link or count. A new chapter closes it again
 * until the reader reaches it: the page may come from that chapter.
 */
export function isUndated(row: db.GateKeyRow): boolean {
  return axisPointOf(row.id) === null && tellsTheStory(row.type) && entryOf(row.id) === null;
}

/**
 * The types that tell nothing of the story, so a page of theirs that
 * nothing dates stays open at every position (settled on 27/12,
 * Thibault can reopen it): a platform, a company, a reference, and the
 * databook cards, known by their number alone, which a test holds. Named
 * (an ADR-091 binding): a type left out waits like the story, the safe
 * side, since a title or a caption can spoil (a volume, a figure).
 */
const NOTHING_OF_THE_STORY: ReadonlySet<string> = new Set([
  'streaming-platform',
  'company',
  'reference',
  'databook-card',
]);

function tellsTheStory(type: string): boolean {
  return !NOTHING_OF_THE_STORY.has(type);
}

/**
 * The types titled after something they hold: volume 103 bears the name
 * of chapter 1044, eight chapters after its first. Named (an ADR-091
 * binding): a type left out shows its title as soon as its page opens.
 */
const TITLED_BY_CONTENT: ReadonlySet<string> = new Set(['volume']);

/**
 * Whether a page's title shows at the position. A volume's waits for its
 * last chapter, and until then it goes by its number, also for a reader
 * who gave no position: the list of volumes would tell them the story.
 */
export function isTitleOpen(id: string, type: string, cursor: ProgressCursor): boolean {
  if (!TITLED_BY_CONTENT.has(type)) return true;
  if (!cursorActive(cursor)) return false;
  const last = knownFrom(id);
  return last === null ? atTheEnd(cursor) : isSourceVisible(last, cursor);
}

/** Whether the reader stands at the last chapter and the last episode the base holds. */
function atTheEnd(cursor: ProgressCursor): boolean {
  memoFresh();
  lastPoints ??= CURSOR_AXES.map(({ axis, sourceType }) => ({
    axis,
    n: db.maxOrdinal(sourceType),
  }));
  return lastPoints.every(({ axis, n }) => n === null || (cursor[axis] ?? 0) >= n);
}

/**
 * A link holds at the position (`since`) and leads to a page the reader
 * has met: a chapter not read, a page met later or never dated must not
 * surface through it. Where to read or watch a work is real-world data,
 * exempt (DATA_MODEL.md, « Availability links »; an ADR-091 binding:
 * without that relation, every link is gated).
 */
export function isEdgeVisible(edge: db.RelationRow, cursor: ProgressCursor): boolean {
  if (!cursorActive(cursor)) return true;
  if (!isSourceVisible(edge.since_source, cursor)) return false;
  if (edge.relation_type === 'available-on') return true;
  return isEntityIdVisible(edge.target_entity_id, cursor);
}

/**
 * `until` anchor reached: the relation visibly ended for this reader.
 * The pure rule lives in `progress.ts` (`isDepartureVisible`) — a
 * departure beyond the cursor renders as CURRENT (revealing it would
 * be a spoiler).
 */
export function edgeEnded(edge: db.RelationRow, cursor: ProgressCursor): boolean {
  return isDepartureVisible(edge.until_source, cursor);
}

/**
 * Whether the reader has met this page: the search's and the links' last
 * word. Read from the gate keys, kept per artifact: a page with hundreds
 * of links asks it for each, and a whole row costs its JSON.
 */
export function isEntityIdVisible(id: string, cursor: ProgressCursor): boolean {
  if (!cursorActive(cursor)) return true;
  const row = gateKeyOf(id);
  return row === undefined ? isSourceVisible(id, cursor) : isEntityVisible(row, cursor);
}

/**
 * How far, in chapters, a debut on one axis may sit from the other's:
 * the anime reorders what it adapts, so a true pair can be twenty
 * chapters apart. Past that the two are not the same moment: the links
 * of the other axis miss their start (Clover: ch. 391, but linked to no
 * episode before 1119), or the page opens at a name given long after
 * the first drawing (A.O.: ep. 460, named by a book closed at ch. 594).
 */
const DEBUT_DRIFT = 20;

/**
 * Where a page first shows on another axis than `axis`, given its debut
 * `n` on that axis: the earliest chapter or episode among its own
 * appearance links (the inferred edges to one), kept only when the
 * adaptation agrees it is the same moment (`DEBUT_DRIFT`). A page drawn
 * without a position stands at its debut in both media, so its first
 * appearance can name the chapter and the episode (WEB_APP.md, « The
 * box »). Null for a chapter or an episode, whose links to the other
 * axis are its adaptation, not a debut.
 */
export function debutBesides(id: string, own: AxisPoint): AxisPoint | null {
  if (axisPointOf(id) !== null) return null;
  let best: AxisPoint | null = null;
  for (const edge of db.listRelationsFrom(id)) {
    if (!edge.is_inferred) continue;
    const point = axisPointOf(edge.target_entity_id);
    if (point === null || point.axis === own.axis) continue;
    if (best === null || point.n < best.n) best = point;
  }
  if (best === null) return null;
  memoFresh();
  adaptations ??= db.listAdaptations();
  const [chapter, episode] = own.axis === 'manga' ? [own.n, best.n] : [best.n, own.n];
  const reached = mangaReachedAt(episode, adaptations);
  if (reached === null) return null;
  // The extra axis may only open what the page's own debut already holds.
  // An episode far before a page that opens late is a drawing without a name.
  const drift = own.axis === 'manga' ? Math.abs(reached - chapter) : chapter - reached;
  return drift <= DEBUT_DRIFT ? best : null;
}

/**
 * The page of the other axis's debut (`debutBesides`), for a page whose
 * first appearance is a chapter or an episode, once the reader has met it.
 */
export function firstBesidesRow(row: db.EntityRow, cursor: ProgressCursor): db.EntityRow | null {
  const own = axisPointOf(row.first_appearance_source);
  const point = own === null ? null : debutBesides(row.id, own);
  const type = CURSOR_AXES.find((entry) => entry.axis === point?.axis)?.sourceType;
  const other = point === null || type === undefined
    ? null
    : db.getEntityById(`${type}:${point.n}`);
  return other !== null && isEntityVisible(other, cursor) ? other : null;
}
