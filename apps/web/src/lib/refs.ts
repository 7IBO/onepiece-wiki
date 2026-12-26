/**
 * How a reference to another page is written. A chapter and an episode
 * are named by their number (« ch. 598 », « ép. 517 »), as every wiki of
 * the series writes them; anything else by its name. These two bindings
 * to well-known types live in the presentation layer (ADR-091) and fall
 * back to the name for any other type.
 */
import type { EntityChip } from '../../server/views';
import { type Locale, tf } from './chrome';

export function hrefOf(chip: Pick<EntityChip, 'urlSegment' | 'slug'>): string {
  return `/${chip.urlSegment}/${chip.slug}`;
}

export function refLabel(chip: EntityChip, locale: Locale): string {
  if (/^\d+$/.test(chip.slug)) {
    if (chip.type === 'manga-chapter') return tf(locale, 'chapterShort', { n: chip.slug });
    if (chip.type === 'anime-episode') return tf(locale, 'episodeShort', { n: chip.slug });
  }
  return chip.name;
}

/** « ch. 598 », or the position as a long phrase for a sentence (« chapitre 598 »). */
export function refPhrase(chip: EntityChip, locale: Locale): string {
  if (/^\d+$/.test(chip.slug)) {
    if (chip.type === 'manga-chapter') return tf(locale, 'chapterLong', { n: chip.slug });
    if (chip.type === 'anime-episode') return tf(locale, 'episodeLong', { n: chip.slug });
  }
  return chip.name;
}
