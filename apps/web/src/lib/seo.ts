/**
 * What search engines read on a public page (docs/SEO.md): the
 * canonical address, the meta description and the robots directive.
 * Pure functions over the view models the pages already build; each
 * page hands the result to Next as its `generateMetadata`.
 */
import type { Metadata } from 'next';
import type { EntityPageView, TypeListView } from '../../server/views';
import { type Locale, t } from './chrome';

/**
 * The production origin every canonical address points to:
 * `onepiece.wiki` is the main domain, `one-piece.wiki` redirects to it.
 * A preview deployment names production as canonical, as it should.
 */
export const SITE_ORIGIN = 'https://onepiece.wiki';

/** Length search engines show before cutting a description. */
export const DESCRIPTION_MAX = 160;

/** Head tags shared by every page that has a canonical address. */
export type PageSeo = {
  readonly description: string;
  readonly canonical: string;
  /** False keeps the page out of the index (`noindex, follow`). */
  readonly indexable: boolean;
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

/** French sets a space before a colon; English does not. */
const COLON: Readonly<Record<Locale, string>> = { en: ': ', fr: '\u00a0: ' };

/**
 * An entity page: its name and type, then what the page holds. No
 * fact of the infobox goes in: a search result is read by someone who
 * has set no progress, and a status, a bounty or a fruit's true name
 * would spoil them before they open the page (Ace « Dead », the fruit
 * of chapter 1044). The page itself gates its facts; the snippet
 * cannot.
 */
export function entityDescription(view: EntityPageView, locale: Locale): string {
  const opening = `${view.name} (${view.typeLabel}, One Piece)`;
  const tail = t(
    locale,
    view.kind === 'entity' ? 'seoEntity' : view.undated ? 'seoUndated' : 'seoGated',
  );
  return clipDescription(`${opening}${COLON[locale]}${tail}`);
}

/** A sub-page carries its section's name first, so no two pages share a description. */
export function sectionDescription(
  view: EntityPageView,
  sectionLabel: string | null,
  locale: Locale,
): string {
  const base = entityDescription(view, locale);
  if (sectionLabel === null) return base;
  return clipDescription(`${sectionLabel}${COLON[locale]}${base}`);
}

/** The `seo` an entity overview's loader returns. */
export function entitySeo(
  view: EntityPageView & { readonly indexable: boolean; },
  locale: Locale,
): PageSeo {
  return {
    description: entityDescription(view, locale),
    canonical: canonicalUrl(`/${view.urlSegment}/${view.slug}`),
    indexable: view.indexable,
  };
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

/** A page's metadata for Next: its title, description, canonical address and robots directive. */
export function pageMetadata(title: string, seo: PageSeo | undefined): Metadata {
  if (seo === undefined) return { title };
  return {
    title,
    description: seo.description,
    alternates: { canonical: seo.canonical },
    ...(seo.indexable ? {} : { robots: { index: false, follow: true } }),
  };
}
