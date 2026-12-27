/**
 * The two gestures that move a position from a chapter or an episode
 * page: « J'ai lu ce chapitre » on one the reader has not said they
 * reached, « J'ai lu le chapitre suivant » on the page of the very
 * chapter they are at, whose next one is hidden from them. Both read
 * the position as the reader gave it, never the gated one: an episode
 * alone does not say which chapter was read.
 */
import { CURSOR_AXES } from '../../server/progress';
import type {
  AppearanceGroupView,
  EntityChip,
  SequenceView,
  SourceItemView,
} from '../../server/views';
import type { Axis, Position } from './position';
import { hrefOf } from './refs';

export type ReadMark = { readonly axis: Axis; readonly n: number; };
export type ReadNext = ReadMark & { readonly href: string; };

/** The axis a type's pages count (chapters, episodes); null for any other type. */
export function axisOf(type: string): Axis | null {
  return CURSOR_AXES.find((entry) => entry.sourceType === type)?.axis ?? null;
}

/** « J'ai lu ce chapitre »: offered until the reader's own position reaches this page. */
export function readHere(type: string, n: number | null, position: Position): ReadMark | null {
  const axis = axisOf(type);
  if (axis === null || n === null) return null;
  const at = position[axis];
  return at !== null && at >= n ? null : { axis, n };
}

/** « J'ai lu le chapitre suivant »: on the page of the chapter the reader is at, when the next one is hidden. */
export function readNext(
  type: string,
  sequence: SequenceView | null,
  position: Position,
): ReadNext | null {
  const axis = axisOf(type);
  if (axis === null || sequence === null || sequence.beyond === null) return null;
  if (position[axis] !== sequence.number) return null;
  return { axis, n: sequence.beyond.number, href: hrefOf(sequence.beyond) };
}

/**
 * Where a page first shows on the other axis (its first episode when it
 * first appears in a chapter, and back), read from its own appearance
 * links. Never guessed from the chapter's adaptation: chapter 1 is
 * adapted by episode 4, and an anime debut can come first. Null for a
 * chapter or an episode, and when the base holds no such link.
 */
export function firstElsewhere(
  pageType: string,
  firstType: string,
  appearances: readonly AppearanceGroupView[],
): EntityChip | null {
  if (axisOf(pageType) !== null || axisOf(firstType) === null) return null;
  let first: SourceItemView | null = null;
  for (const group of appearances) {
    if (group.type === firstType || axisOf(group.type) === null) continue;
    for (const item of group.items) {
      const before = first === null || first.number === null
        || (item.number ?? Infinity) < first.number;
      if (item.number !== null && before) first = item;
    }
  }
  return first?.chip ?? null;
}
