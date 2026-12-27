/**
 * How a numbered page is headed: « Chapitre 69 », its name under it. The
 * box and the pager then leave out what the head already says. Pure
 * functions of the view, so the components only lay them out.
 */
import type { EntityPageView, EntityView, InfoboxRowView } from '../../server/views';
import { type Locale, t } from './chrome';
import { numberedTitle } from './refs';

/** « Chapitre 69 » for a numbered page, whose name then reads under it; null otherwise. */
export function pageHeading(view: EntityPageView, locale: Locale): string | null {
  if (view.kind !== 'entity' || view.sequence === null) return null;
  const title = numberedTitle(view.type, view.sequence.number, locale);
  return title === view.name ? null : title;
}

/**
 * On a numbered page the box leaves out the number and the name, which
 * the head says, also when the name is only « Chapitre 1043 » until the
 * real title is known.
 */
export function saidAbove(view: EntityView, row: InfoboxRowView, locale: Locale): boolean {
  if (view.sequence === null) return false;
  if (numberedTitle(view.type, view.sequence.number, locale) === null) return false;
  return row.id === view.sequence.propertyId
    || (row.entry.until === null && row.entry.display === view.name);
}

/**
 * A numbered neighbour says its number (« Chapitre 68 ») over its name;
 * one with no name of its own says only which way it is.
 */
export function pagerLabel(
  view: EntityView,
  neighbour: { readonly number: number; readonly chip: { readonly name: string; }; },
  side: 'previous' | 'next',
  locale: Locale,
): string {
  const title = numberedTitle(view.type, neighbour.number, locale);
  return title === null || title === neighbour.chip.name ? t(locale, side) : title;
}
