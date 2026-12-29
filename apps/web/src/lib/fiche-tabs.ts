/**
 * The tabs of a page (docs/design.md, « Les règles des onglets », settled
 * on 20/12): Overview first, Sources last; between them, a tab exists
 * only when it shows more than the overview at the reader's position,
 * and a tab that lists pages, images or works carries their count. A
 * tab never changes name with the position; it disappears when empty.
 * Each tab has its own address, in English, that never carries the
 * position.
 */
import type { EntityView } from '../../server/views';
import { type Locale, t } from './chrome';
import { WORK_IMAGES_SHOWN } from './images';
import { linkCount, pageLinks } from './page-links';

export type FicheTab = {
  /** The address segment after the page's; '' for the overview. */
  readonly id: string;
  readonly label: string;
  readonly count: number | null;
};

/** Rows of a page's main list the overview shows before its tab takes over. */
export const LIST_PREVIEW = 12;

function membersTab(view: EntityView, locale: Locale): FicheTab | null {
  const template = view.template;
  if (template.kind === 'crew') {
    const total = template.members.length + template.former.length;
    if (template.former.length === 0 && template.members.length <= LIST_PREVIEW) return null;
    return { id: 'members', label: t(locale, 'members'), count: total };
  }
  if (template.kind === 'devil-fruit') {
    const total = template.users.length + template.former.length;
    if (total < 2 || (template.former.length === 0 && template.users.length <= LIST_PREVIEW)) {
      return null;
    }
    return { id: 'users', label: t(locale, 'users'), count: total };
  }
  return null;
}

/** An arc's chapters, a saga's arcs: one tab per ordered set, named by its type. */
function contentTabs(view: EntityView): FicheTab[] {
  if (view.template.kind !== 'container') return [];
  const out: FicheTab[] = [];
  for (const group of view.template.groups) {
    const first = group.items[0];
    if (first === undefined) continue;
    out.push({ id: first.chip.urlSegment, label: group.label, count: group.items.length });
  }
  return out;
}

export function ficheTabs(view: EntityView, locale: Locale): readonly FicheTab[] {
  const tabs: FicheTab[] = [{ id: '', label: t(locale, 'tabOverview'), count: null }];
  const members = membersTab(view, locale);
  if (members !== null) tabs.push(members);
  tabs.push(...contentTabs(view));
  const related = linkCount(pageLinks(view));
  if (related > 0) tabs.push({ id: 'relations', label: t(locale, 'tabRelations'), count: related });
  const appearances = view.appearances.reduce((sum, group) => sum + group.count, 0);
  if (appearances > 0) {
    tabs.push({ id: 'appearances', label: t(locale, 'tabAppearances'), count: appearances });
  }
  if (WORK_IMAGES_SHOWN && view.gallery.length > 0) {
    tabs.push({ id: 'gallery', label: t(locale, 'tabGallery'), count: view.gallery.length });
  }
  tabs.push({ id: 'sources', label: t(locale, 'tabSources'), count: null });
  return tabs;
}

export function findTab(tabs: readonly FicheTab[], id: string): FicheTab | null {
  return tabs.find((tab) => tab.id === id) ?? null;
}

/** Tabs of the site's first version, under their names since 26/12. */
const RENAMED_TABS: Readonly<Record<string, string>> = {
  'former-members': 'members',
  'former-users': 'users',
};

/** Tabs some page can have, whatever its type. */
const KNOWN_TABS: ReadonlySet<string> = new Set([
  'members',
  'users',
  'relations',
  'appearances',
  'gallery',
  'sources',
]);

export type TabFallback = { readonly to: string; readonly permanent: boolean; };

/**
 * Where the address of a tab this page does not show goes. A renamed tab
 * answers under its new name, for good: the new address then falls back
 * like any other when the position hides it. A tab some page can have goes to
 * the overview for now: tabs come and go with the reader's position, so a
 * link shared by a reader further on must not end on a 404. Anything else
 * (null) is a 404. `typeSegments` are the address segments of the types,
 * which name an arc's or a saga's own tabs.
 */
export function tabFallback(id: string, typeSegments: ReadonlySet<string>): TabFallback | null {
  // For good, whatever the position: the new address falls back on its own when absent.
  const renamed = RENAMED_TABS[id];
  if (renamed !== undefined) return { to: renamed, permanent: true };
  if (KNOWN_TABS.has(id) || typeSegments.has(id)) return { to: '', permanent: false };
  return null;
}
