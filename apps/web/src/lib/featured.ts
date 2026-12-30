/**
 * The sections the header, the menu and the home put forward, in order
 * (ADR-091: a section the reader's position leaves empty, or a schema no
 * longer declares, is left out). Every other one is in the menu and at
 * the foot of each page.
 */
import type { ChromeKey } from './chrome';
import type { NavGroup } from './nav';

export type Featured = {
  readonly href: string;
  readonly label: string;
  readonly tagline: ChromeKey;
  readonly glyph: string;
  readonly hue: number;
};

const SECTIONS = [
  { href: '/characters', tagline: 'tagCharacters', glyph: '人', hue: 232 },
  { href: '/crews', tagline: 'tagCrews', glyph: '団', hue: 20 },
  { href: '/devil-fruits', tagline: 'tagFruits', glyph: '実', hue: 292 },
  { href: '/locations', tagline: 'tagLocations', glyph: '島', hue: 150 },
  { href: '/ships', tagline: 'tagShips', glyph: '船', hue: 48 },
  { href: '/chronology', tagline: 'tagStory', glyph: '編', hue: 95 },
] as const satisfies readonly Omit<Featured, 'label'>[];

/** Left to the home and the menu: the header has room for five. */
const NOT_IN_HEADER: ReadonlySet<string> = new Set(['/ships']);

export function featuredSections(nav: readonly NavGroup[]): readonly Featured[] {
  const labels = new Map(
    nav.flatMap((group) => group.items.map((item) => [item.href, item.label] as const)),
  );
  return SECTIONS.flatMap((section) => {
    const label = labels.get(section.href);
    return label === undefined ? [] : [{ ...section, label }];
  });
}

export function headerSections(nav: readonly NavGroup[]): readonly Featured[] {
  return featuredSections(nav).filter((section) => !NOT_IN_HEADER.has(section.href));
}

/** The character of a section that the home does not put forward. */
const OTHER_GLYPHS: Readonly<Record<string, string>> = {
  '/organizations': '組',
  '/weapons': '武',
};

/** The character drawn large on a section's own page, and on a card with no Japanese name. */
export function sectionGlyph(href: string): string | null {
  return SECTIONS.find((section) => section.href === href)?.glyph ?? OTHER_GLYPHS[href] ?? null;
}

/** The section that a path belongs to: the longest prefix wins, and `/` only matches itself. */
export function currentHref(path: string, hrefs: readonly string[]): string | null {
  let best: string | null = null;
  for (const href of hrefs) {
    const match = href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
    if (match && (best === null || href.length > best.length)) best = href;
  }
  return best;
}
