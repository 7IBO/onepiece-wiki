/**
 * How a reference to another page is written. A chapter, an episode and
 * a volume are named by their number (« ch. 598 », « ép. 517 »,
 * « tome 8 »), as every wiki of the series writes them, and their page
 * is titled the same way (« Chapitre 69 »); anything else by its name.
 * These bindings to well-known types live in the presentation layer
 * (ADR-091) and fall back to the name for any other type.
 */
import type { FactRankView } from '../../server/facts';
import type { EntityChip } from '../../server/views';
import { type ChromeKey, type Locale, t, tf } from './chrome';

const SHORT: Readonly<Record<string, ChromeKey>> = {
  'manga-chapter': 'chapterShort',
  'anime-episode': 'episodeShort',
  volume: 'volumeShort',
};
const NOUN: Readonly<Record<string, ChromeKey>> = {
  'manga-chapter': 'nounChapter',
  'anime-episode': 'nounEpisode',
  arc: 'nounArc',
  volume: 'nounVolume',
};
const TITLE: Readonly<Record<string, ChromeKey>> = {
  'manga-chapter': 'chapterTitle',
  'anime-episode': 'episodeTitle',
  volume: 'volumeTitle',
};

export function hrefOf(chip: Pick<EntityChip, 'urlSegment' | 'slug'>): string {
  return `/${chip.urlSegment}/${chip.slug}`;
}

export function refLabel(chip: EntityChip, locale: Locale): string {
  const key = SHORT[chip.type];
  return key !== undefined && isNumbered(chip) ? tf(locale, key, { n: chip.slug }) : chip.name;
}

/** True when a page is referred to by its number rather than its name. */
export function isNumbered(chip: EntityChip): boolean {
  return SHORT[chip.type] !== undefined && /^\d+$/.test(chip.slug);
}

/** « Chapitre 69 », the title of a numbered page; null for a type named by its name. */
export function numberedTitle(type: string, n: number | null, locale: Locale): string | null {
  const key = TITLE[type];
  return key === undefined || n === null ? null : tf(locale, key, { n });
}

function ordinal(n: number, locale: Locale): string {
  if (locale === 'fr') return n === 1 ? '1ᵉʳ' : `${n}ᵉ`;
  const tens = n % 100;
  const suffix = tens > 10 && tens < 14
    ? 'th'
    : ({ 1: 'st', 2: 'nd', 3: 'rd' } as const)[n % 10 as 1 | 2 | 3] ?? 'th';
  return `${n}${suffix}`;
}

/**
 * « 1ᵉʳ chapitre sur 27 ». The French ordinal is the masculine one, as
 * every type named here is (chapitre, épisode, arc, tome); any other
 * type says its number (« saga n° 2 »), which agrees with any noun.
 */
export function rankLabel(rank: FactRankView, locale: Locale): string {
  const key = NOUN[rank.type];
  if (key === undefined) {
    return tf(locale, 'rankPlain', { noun: rank.typeLabel.toLocaleLowerCase(locale), n: rank.n });
  }
  const values = { noun: t(locale, key), n: rank.n, ord: ordinal(rank.n, locale) };
  return rank.of === null
    ? tf(locale, 'rankOpen', values)
    : tf(locale, 'rankOf', { ...values, of: rank.of });
}
