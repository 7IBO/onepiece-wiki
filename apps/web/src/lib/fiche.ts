/**
 * Loads a page for a reader. A reader who has said nothing yet sees the
 * page as at its first sight (`firstSightOf`; settled on 26/12, ADR-141,
 * Thibault can reopen it): an empty position would otherwise show every
 * fact up to the last chapter, the opposite of what the site promises.
 * A page that also debuts in the other medium stands at both debuts
 * (settled on 27/12): its first appearance then names the chapter and
 * the episode. Drawn for a reader with no position (`unpositioned`),
 * what nothing dates still shows, as in the lists (ADR-142), except a
 * sensitive value on a dated page, which may come after it (ADR-143).
 */
import type { AxisPoint, ProgressCursor, UnpositionedCursor } from '../../server/progress';
import { cursorAtPoint } from '../../server/progress';
import type { EntityPageView } from '../../server/views';
import { buildEntityView, firstSightOf } from '../../server/views';
import type { Axis } from './position';
import { gateFor, type Reader } from './reader';

export type FicheLoad = {
  readonly view: EntityPageView;
  /**
   * Where the page is drawn for a reader with no position: a chapter or
   * an episode, or 'undated' when only its undated facts are shown.
   */
  readonly drawnAt: AxisPoint | 'undated' | null;
  /**
   * When it also debuts in the other medium, the cursor it is drawn at:
   * both its debuts, the chapter raised to what the episode already
   * reaches (`gateFor`), so the bar names what the page really shows.
   */
  readonly drawnBoth: ProgressCursor | null;
  /** The position the page is drawn at: what its links are gated by. */
  readonly cursor: ProgressCursor;
  /** True when the reader has no position: the page says so and offers one. */
  readonly unpositioned: boolean;
};

/** Nothing dated is reached: only undated facts show. */
const BEFORE_EVERYTHING: UnpositionedCursor = { manga: 0, anime: 0, unpositioned: true };

export async function loadFiche(
  type: string,
  slug: string,
  reader: Reader,
  scope: string | null,
): Promise<FicheLoad | null> {
  if (reader.positioned) {
    const view = await buildEntityView(type, slug, reader.locale, reader.gate, scope);
    if (view === null) return null;
    return { view, drawnAt: null, drawnBoth: null, cursor: reader.gate, unpositioned: false };
  }
  const sight = await firstSightOf(type, slug);
  const besides = sight === null || sight === 'undated' ? null : sight.besides;
  const at = sight === null
    ? reader.gate
    : sight === 'undated'
    ? BEFORE_EVERYTHING
    : unpositioned(atBoth(gateFor(cursorAtPoint(sight)), besides));
  const view = await buildEntityView(type, slug, reader.locale, at, scope);
  const drawnBoth = besides === null ? null : at;
  return view === null
    ? null
    : { view, drawnAt: sight, drawnBoth, cursor: at, unpositioned: true };
}

function unpositioned(cursor: ProgressCursor): UnpositionedCursor {
  return { manga: cursor.manga, anime: cursor.anime, unpositioned: true };
}

/**
 * The medium a reader still has to finish before a page nothing dates
 * opens (`isUndated`): the other one when they stand at the end of one,
 * null when both are left. The bar names it and opens the sheet on it.
 */
export function axisToFinish(reader: Reader): Axis | null {
  const done = (axis: Axis): boolean => {
    const last = reader.extent[axis];
    return last === null || (reader.gate[axis] ?? 0) >= last;
  };
  if (done('manga') && !done('anime')) return 'anime';
  if (done('anime') && !done('manga')) return 'manga';
  return null;
}

/** The gate at a first sight, moved on to the debut in the other medium; never back. */
function atBoth(gate: ProgressCursor, besides: AxisPoint | null): ProgressCursor {
  if (besides === null) return gate;
  return { ...gate, [besides.axis]: Math.max(gate[besides.axis] ?? 0, besides.n) };
}
