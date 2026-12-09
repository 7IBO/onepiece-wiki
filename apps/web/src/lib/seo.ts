/**
 * What search engines read on a public page (THI-2477, docs/SEO.md):
 * the canonical address and the meta description. Pure functions over
 * the view models the routes already load, so a description can never
 * say more than the page shows to the same visitor: the view is
 * spoiler-gated before it gets here.
 *
 * The routes call these in their loaders (where the locale is known)
 * and hand the result to `head`.
 */
import type { EntityPageView, TypeListView } from '../api';
import { type Locale, t } from './chrome';

/**
 * The production origin every canonical address points to. Settled by
 * THI-2440: `onepiece.wiki` is the main domain. A preview deployment
 * therefore names production as canonical, which is what it should do.
 */
export const SITE_ORIGIN = 'https://onepiece.wiki';

/** Length search engines show before cutting a description. */
export const DESCRIPTION_MAX = 160;

/** Head tags shared by every page that has a canonical address. */
export type PageSeo = {
  readonly description: string;
  readonly canonical: string;
};

export function canonicalUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_ORIGIN}${clean === '/' ? '/' : clean.replace(/\/+$/, '')}`;
}

/** Cut at a word boundary under `max`, with an ellipsis when cut. */
export function clipDescription(text: string, max: number = DESCRIPTION_MAX): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const room = flat.slice(0, max - 1);
  const lastSpace = room.lastIndexOf(' ');
  const cut = lastSpace > max / 2 ? room.slice(0, lastSpace) : room;
  return `${cut.replace(/[\s,;:.–—-]+$/, '')}…`;
}

/** French sets a space before a colon and a semicolon; English does not. */
const PUNCTUATION: Readonly<Record<Locale, { readonly colon: string; readonly join: string; }>> = {
  en: { colon: ': ', join: '; ' },
  fr: { colon: ' : ', join: ' ; ' },
};

function lead(name: string, typeLabel: string): string {
  return `${name} (${typeLabel}, One Piece).`;
}

/**
 * An entity page: its name and type, then the facts of its infobox in
 * the order the page shows them, then its first appearance. A row that
 * only repeats the name (`Name`, `Title`) is left out, since the
 * description already opens on it.
 */
export function entityDescription(view: EntityPageView, locale: Locale): string {
  const opening = lead(view.name, view.typeLabel);
  if (view.kind === 'gated') return clipDescription(`${opening} ${t(locale, 'seoGated')}`);
  const { colon, join } = PUNCTUATION[locale];
  const facts: string[] = [];
  for (const row of view.infobox) {
    const value = row.entry.display.trim();
    if (value === '' || value === view.name) continue;
    facts.push(`${row.label}${colon}${value}`);
  }
  for (const row of view.infoboxRelations) {
    const names = row.chips.map((chip) => chip.name).join(', ');
    if (names !== '') facts.push(`${row.label}${colon}${names}`);
  }
  if (view.firstAppearance !== null) {
    facts.push(`${t(locale, 'firstAppearance')}${colon}${view.firstAppearance.name}`);
  }
  const body = facts.length === 0 ? '' : ` ${facts.join(join)}.`;
  return clipDescription(`${opening}${body}`);
}

/** A sub-page carries its section's name first, so no two pages share a description. */
export function sectionDescription(
  view: EntityPageView,
  sectionLabel: string | null,
  locale: Locale,
): string {
  const base = entityDescription(view, locale);
  if (sectionLabel === null) return base;
  const { colon } = PUNCTUATION[locale];
  return clipDescription(`${sectionLabel}${colon}${base}`);
}

export function typeListDescription(view: TypeListView, locale: Locale): string {
  const count = new Intl.NumberFormat(locale).format(view.items.length);
  return clipDescription(
    t(locale, 'seoTypeList').replace('{label}', view.label).replace('{count}', count),
  );
}

export function homeDescription(locale: Locale): string {
  return clipDescription(t(locale, 'seoHome'));
}

/** The `head` entries for a page's description and canonical address. */
export function seoHead(seo: PageSeo | undefined): {
  readonly meta: readonly { readonly name: string; readonly content: string; }[];
  readonly links: readonly { readonly rel: string; readonly href: string; }[];
} {
  if (seo === undefined) return { meta: [], links: [] };
  return {
    meta: [{ name: 'description', content: seo.description }],
    links: [{ rel: 'canonical', href: seo.canonical }],
  };
}
