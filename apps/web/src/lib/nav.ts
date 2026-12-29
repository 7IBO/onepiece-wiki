/**
 * What the header, the menu and the footer need on every page: the wiki's sections
 * with their counts at the reader's position, and the position named
 * the way a reader says it (« Ch. 1043, Wano »).
 */
import { cache } from 'react';
import { buildProgressPicker, buildTypeGroups, type ProgressPickerView } from '../../server/views';
import { arcAt } from './arcs';
import { type Locale, t, tf } from './chrome';
import { leadingAxis } from './position';
import type { Reader } from './reader';

export type NavItem = {
  readonly href: string;
  readonly label: string;
  readonly count: number | null;
};

export type NavGroup = {
  /** `world` and `story` are the wiki's content; `wiki` is about the site itself. */
  readonly id: 'world' | 'story' | 'wiki';
  readonly label: string;
  readonly items: readonly NavItem[];
};

export type PositionLabel = {
  /** « Ch. 1043 » or « Ép. 1070 ». */
  readonly short: string;
  /** The arc it falls in, when the corpus places it. */
  readonly arc: string | null;
};

/** The schema's `ui_hint.group`s of the story itself: the works, their arcs and sagas, its events. */
const STORY_GROUPS: ReadonlySet<string> = new Set(['sources', 'narrative', 'events']);

/** The groups about the wiki's own material (its images, its references), not the universe. */
const WIKI_GROUPS: ReadonlySet<string> = new Set(['media', 'meta']);

export const buildNav = cache(async (reader: Reader): Promise<readonly NavGroup[]> => {
  const { groups } = await buildTypeGroups(reader.locale, reader.gate);
  const world: NavItem[] = [];
  const story: NavItem[] = [];
  const wiki: NavItem[] = [];
  for (const group of groups) {
    const into = STORY_GROUPS.has(group.id) ? story : WIKI_GROUPS.has(group.id) ? wiki : world;
    for (const type of group.types) {
      into.push({ href: `/${type.urlSegment}`, label: type.label, count: type.count });
    }
  }
  // The chronology reads the works and their arcs: it opens the story's group.
  story.unshift({ href: '/chronology', label: t(reader.locale, 'chronology'), count: null });
  wiki.push({ href: '/credits', label: t(reader.locale, 'credits'), count: null });
  wiki.push({ href: '/takedown', label: t(reader.locale, 'takedown'), count: null });
  wiki.push({ href: '/legal', label: t(reader.locale, 'legal'), count: null });
  const out: NavGroup[] = [];
  if (world.length > 0) {
    out.push({ id: 'world', label: t(reader.locale, 'groupWorld'), items: world });
  }
  if (story.length > 0) {
    out.push({ id: 'story', label: t(reader.locale, 'groupStory'), items: story });
  }
  out.push({ id: 'wiki', label: t(reader.locale, 'groupWiki'), items: wiki });
  return out;
});

/**
 * The scale of arcs never changes inside a deployment (the database is
 * read-only), so it is built once per language and kept.
 */
const pickers = new Map<Locale, Promise<ProgressPickerView>>();

export function progressPicker(locale: Locale): Promise<ProgressPickerView> {
  let found = pickers.get(locale);
  if (found === undefined) {
    found = buildProgressPicker(locale);
    pickers.set(locale, found);
  }
  return found;
}

export async function positionLabel(reader: Reader): Promise<PositionLabel | null> {
  const axis = leadingAxis(reader.cursor);
  if (axis === null) return null;
  const n = reader.cursor[axis];
  if (n === null) return null;
  const short = tf(reader.locale, axis === 'manga' ? 'positionChapter' : 'positionEpisode', { n });
  return { short, arc: arcAt(await progressPicker(reader.locale), axis, n)?.name ?? null };
}
