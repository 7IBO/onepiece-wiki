/**
 * Loads a page for a reader. A reader who has said nothing yet sees the
 * page as at its first sight (`firstSightOf`; settled on 26/12, ADR-141,
 * Thibault can reopen it): an empty position would otherwise show every
 * fact up to the last chapter, the opposite of what the site promises.
 * Home, lists and search keep showing everything until a position is set.
 */
import type { AxisPoint, ProgressCursor } from '../../server/progress';
import { cursorAtPoint } from '../../server/progress';
import type { EntityPageView } from '../../server/views';
import { buildEntityView, firstSightOf } from '../../server/views';
import { gateFor, type Reader } from './reader';

export type FicheLoad = {
  readonly view: EntityPageView;
  /**
   * Where the page is drawn for a reader with no position: a chapter or
   * an episode, or 'undated' when only its undated facts are shown.
   */
  readonly drawnAt: AxisPoint | 'undated' | null;
  /** True when the reader has no position: the page says so and offers one. */
  readonly unpositioned: boolean;
};

/** Nothing dated is reached: only undated facts show. */
const BEFORE_EVERYTHING: ProgressCursor = { manga: 0, anime: 0 };

export async function loadFiche(
  type: string,
  slug: string,
  reader: Reader,
  scope: string | null,
): Promise<FicheLoad | null> {
  if (reader.positioned) {
    const view = await buildEntityView(type, slug, reader.locale, reader.gate, scope);
    return view === null ? null : { view, drawnAt: null, unpositioned: false };
  }
  const sight = await firstSightOf(type, slug);
  const at = sight === null
    ? reader.gate
    : sight === 'undated'
    ? BEFORE_EVERYTHING
    : gateFor(cursorAtPoint(sight));
  const view = await buildEntityView(type, slug, reader.locale, at, scope);
  return view === null ? null : { view, drawnAt: sight, unpositioned: true };
}
