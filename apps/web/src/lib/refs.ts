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
import { type ChromeKey, formatCount, type Locale, t, tf } from './chrome';

const SHORT: Readonly<Record<string, ChromeKey>> = {
  'manga-chapter': 'chapterShort',
  'anime-episode': 'episodeShort',
  volume: 'volumeShort',
};
const NOUN: Readonly<Record<string, readonly [ChromeKey, ChromeKey]>> = {
  'manga-chapter': ['nounChapter', 'nounChapters'],
  'anime-episode': ['nounEpisode', 'nounEpisodes'],
  arc: ['nounArc', 'nounArcs'],
  volume: ['nounVolume', 'nounVolumes'],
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

const SAID_IN: Readonly<Record<string, ChromeKey>> = {
  'databook-card': 'saidInCard',
  sbs: 'saidInSbs',
};

/**
 * Where a value was said when it is not a moment of the story: « la
 * fiche de databook 0559 », « le SBS du tome 74 ». Null for a chapter,
 * an episode or a volume, which date it.
 */
export function saidIn(chip: EntityChip, locale: Locale): string | null {
  if (isNumbered(chip)) return null;
  const key = SAID_IN[chip.type];
  const n = /\d+$/.exec(chip.slug)?.[0];
  return key === undefined || n === undefined ? chip.name : tf(locale, key, { n });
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
  const nouns = NOUN[rank.type];
  if (nouns === undefined) {
    return tf(locale, 'rankPlain', { noun: rank.typeLabel.toLocaleLowerCase(locale), n: rank.n });
  }
  const values = { noun: t(locale, nouns[0]), n: rank.n, ord: ordinal(rank.n, locale) };
  if (rank.of !== null) return tf(locale, 'rankOf', { ...values, of: rank.of });
  return tf(locale, rank.parentType === 'saga' ? 'rankInSaga' : 'rankOpen', values);
}

/** « 27 chapitres », « 12 chapitres jusqu’ici »; the bare figure for a type with no noun here. */
export function countLabel(
  n: number,
  type: string | null,
  complete: boolean,
  locale: Locale,
): string {
  const nouns = type === null ? undefined : NOUN[type];
  const noun = nouns === undefined ? '' : t(locale, nouns[n === 1 ? 0 : 1]);
  return tf(locale, complete ? 'countOf' : 'countSoFar', { n: formatCount(locale, n), noun })
    .replace(/\s+/g, ' ')
    .trim();
}
