/**
 * The colour of a page or a card (docs/design-system.md, « Colour »).
 * Only the hue changes: the lightness and the strength are fixed in
 * `tokens.css`, so ink stays readable on every one of them.
 *
 * It is read from the type and the id alone, both in the address the
 * reader opened: a colour taken from a crew would tell which one a
 * character joins later. An image the reader may see gives its own hue
 * instead, so the page and its image are one colour.
 */
import type { CSSProperties } from 'react';

/** The hues people and crews are spread over. */
export const SPREAD: readonly number[] = [232, 262, 292, 325, 20, 48, 95, 150, 185];

const DEFAULT_HUE = 232;

/** Types with a colour of their own (ADR-091: one without falls back to the default). */
const TYPE_HUES: Readonly<Record<string, number>> = {
  character: 232,
  crew: 20,
  organization: 262,
  'devil-fruit': 292,
  location: 150,
  ship: 48,
  weapon: 325,
  arc: 185,
  saga: 185,
  'manga-chapter': 185,
  'anime-episode': 262,
  volume: 48,
};

/** Types whose pages each take a hue of their own: a list of them would else be one flat colour. */
const SPREAD_TYPES: ReadonlySet<string> = new Set(['character', 'crew', 'organization']);

function hash(text: string): number {
  let value = 7;
  for (const char of text) value = (value * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return value;
}

export function typeHue(type: string): number {
  return TYPE_HUES[type] ?? DEFAULT_HUE;
}

export function pageHue(type: string, slug: string, image: number | null = null): number {
  if (image !== null) return image;
  if (!SPREAD_TYPES.has(type)) return typeHue(type);
  return SPREAD[hash(slug) % SPREAD.length] ?? DEFAULT_HUE;
}

/** The hue as the `.hue` class reads it. */
export function hueStyle(hue: number): CSSProperties {
  return { '--h': hue } as CSSProperties;
}
