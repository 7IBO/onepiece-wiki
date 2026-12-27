/**
 * The two gestures that move a position from a chapter or an episode
 * page: « J'ai lu ce chapitre » on one the reader has not said they
 * reached, « J'ai lu le chapitre suivant » on the page of the very
 * chapter they are at, whose next one is hidden from them. Both read
 * the position as the reader gave it, never the gated one: an episode
 * alone does not say which chapter was read.
 */
import { CURSOR_AXES } from '../../server/progress';
import type { SequenceView } from '../../server/views';
import type { Axis, Position } from './position';
import { hrefOf } from './refs';

export type ReadMark = { readonly axis: Axis; readonly n: number; };
export type ReadNext = ReadMark & { readonly href: string; };

/** The axis a type's pages count (chapters, episodes); null for any other type. */
export function axisOf(type: string): Axis | null {
  return CURSOR_AXES.find((entry) => entry.sourceType === type)?.axis ?? null;
}

/**
 * The position once the reader says they reached `mark`, or null when
 * it says nothing new: they are there already, or `mark` is a chapter
 * and they watch the anime only, whose chapters are worked out from the
 * episode (a chapter set by hand would stop that, `gateCursor`). No axis
 * ever goes back.
 */
export function movedTo(position: Position, mark: ReadMark): Position | null {
  const at = position[mark.axis];
  if (mark.axis === 'manga' && at === null && position.anime !== null) return null;
  return at !== null && at >= mark.n ? null : { ...position, [mark.axis]: mark.n };
}

/** « J'ai lu ce chapitre »: offered while it would move the reader's own position (`movedTo`). */
export function readHere(type: string, n: number | null, position: Position): ReadMark | null {
  const axis = axisOf(type);
  if (axis === null || n === null) return null;
  return movedTo(position, { axis, n }) === null ? null : { axis, n };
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
