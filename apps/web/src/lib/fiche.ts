/**
 * Loads a page for a reader. A reader who has said nothing yet sees the
 * page as at its first appearance (settled on 26/12, docs/design.md,
 * « Sans position »): an empty position would otherwise show every fact
 * up to the last chapter, the opposite of what the site promises. Home,
 * lists and search keep showing everything until a position is set.
 */
import { CURSOR_AXES } from '../../server/progress';
import type { EntityChip, EntityPageView, ProgressCursor } from '../../server/views';
import { buildEntityView } from '../../server/views';
import { gateFor, type Reader } from './reader';

export type FicheLoad = {
  readonly view: EntityPageView;
  /** The appearance the page is drawn at, when the reader has no position. */
  readonly firstSight: EntityChip | null;
  /** True when the reader has no position: the page says so and offers one. */
  readonly unpositioned: boolean;
};

function cursorAt(type: string, slug: string): ProgressCursor | null {
  if (!/^\d+$/.test(slug)) return null;
  const axis = CURSOR_AXES.find((entry) => entry.sourceType === type)?.axis;
  if (axis === undefined) return null;
  const n = Number(slug);
  return { manga: axis === 'manga' ? n : null, anime: axis === 'anime' ? n : null };
}

export async function loadFiche(
  type: string,
  slug: string,
  reader: Reader,
  scope: string | null,
): Promise<FicheLoad | null> {
  const view = await buildEntityView(type, slug, reader.locale, reader.gate, scope);
  if (view === null) return null;
  if (reader.positioned || view.kind !== 'entity') {
    return { view, firstSight: null, unpositioned: !reader.positioned };
  }
  const anchor = view.firstAppearance;
  const at = anchor === null ? cursorAt(view.type, view.slug) : cursorAt(anchor.type, anchor.slug);
  if (at === null) return { view, firstSight: null, unpositioned: true };
  const drawn = await buildEntityView(type, slug, reader.locale, gateFor(at), scope);
  if (drawn === null || drawn.kind !== 'entity') {
    return { view, firstSight: null, unpositioned: true };
  }
  return { view: drawn, firstSight: anchor, unpositioned: true };
}
