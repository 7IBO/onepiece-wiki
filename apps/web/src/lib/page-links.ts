/**
 * The links of a page to other pages, as its Relations tab lists them:
 * the relation groups of the view model, with the crew and the fruit the
 * overview already names put back (settled on 29/12, Thibault can reopen
 * it), so the tab says everything the page is linked to. The two ways of
 * a mutual relation (Ace is family of Luffy, Luffy of Sabo) read as one
 * group, and a page is listed once when a surer link already names it.
 * The relation ids are presentation bindings (ADR-091): without them the
 * groups stay as the schema gives them.
 */
import type { ImageView } from '../../server/images';
import type { EntityChip, EntityView, RelationItemView } from '../../server/views';

export type PageLink = {
  readonly target: EntityChip;
  readonly image: ImageView | null;
  /** What the link says (a role in a crew), else who the page is. */
  readonly detail: string | null;
  readonly since: EntityChip | null;
  /** Where the link ended: a ship lost, a sword given back. */
  readonly until: EntityChip | null;
};

export type PageLinkGroup = {
  readonly key: string;
  readonly label: string;
  readonly items: readonly PageLink[];
};

/** Relations that hold both ways: their two directions are one group. */
const MUTUAL: ReadonlySet<string> = new Set([
  'ally-of',
  'enemy-of',
  'family-of',
  'friend-of',
  'rival-of',
]);

/** Who ate a fruit also holds it: the second link repeats the first, on either page. */
const HOLDS = 'held-by.inverse';
const HELD_BY = 'held-by';

function fromItem(item: RelationItemView): PageLink {
  return {
    target: item.target,
    image: item.image,
    // An arc's second line is its bare number: it says nothing beside a name.
    detail: item.epistemic?.label ?? (/^\d+$/.test(item.secondary ?? '') ? null : item.secondary),
    since: item.since,
    until: item.until,
  };
}

/** The crews and the fruit of a character, which its overview shows first. */
function overviewGroups(view: EntityView): PageLinkGroup[] {
  const groups: PageLinkGroup[] = [];
  if (view.template.kind === 'character') {
    for (const crew of view.template.crews) {
      const item: PageLink = {
        target: crew.crew,
        image: null,
        detail: [crew.role, crew.rank].filter((part) => part !== null).join(' · ') || null,
        // The dates of the crews are an import's default, not yet checked.
        since: null,
        until: null,
      };
      const known = groups[0];
      if (known === undefined) groups.push({ key: 'member-of', label: crew.label, items: [item] });
      else groups[0] = { ...known, items: [...known.items, item] };
    }
  }
  const held = view.relations.find((group) => group.key === HOLDS);
  for (const row of view.infoboxRelations) {
    if (view.template.kind !== 'character') break;
    groups.push({
      key: row.key,
      label: row.label,
      items: row.chips.map((target) => {
        const same = held?.items.find((item) => item.target.id === target.id);
        return same === undefined
          ? { target, image: null, detail: null, since: null, until: null }
          : fromItem(same);
      }),
    });
  }
  return groups;
}

/** Every link of the page, by relation; none when the overview shows them all. */
export function pageLinks(view: EntityView): readonly PageLinkGroup[] {
  if (view.relations.length === 0) return [];
  const groups = overviewGroups(view);
  const eaten = new Set(groups.flatMap((group) => group.items.map((item) => item.target.id)));
  if (view.template.kind === 'devil-fruit') {
    for (const user of [...view.template.users, ...view.template.former]) eaten.add(user.chip.id);
  }
  const own: PageLinkGroup[] = [];
  for (const group of view.relations) {
    // Two links to one page, « brother » then « sworn brother »: the later one stands.
    const items = group.items
      .filter((item, at, all) =>
        !all.slice(at + 1).some((next) => next.target.id === item.target.id)
      )
      .filter((item) => !isHolding(group.key) || !eaten.has(item.target.id))
      .map(fromItem);
    if (items.length === 0) continue;
    const base = group.key.replace(/\.inverse$/, '');
    const at = MUTUAL.has(base) ? own.findIndex((entry) => entry.key === base) : -1;
    const known = own[at];
    if (known === undefined) {
      own.push({ key: MUTUAL.has(base) ? base : group.key, label: group.label, items });
      continue;
    }
    const there = new Set(known.items.map((item) => item.target.id));
    own[at] = {
      ...known,
      items: [...known.items, ...items.filter((item) => !there.has(item.target.id))],
    };
  }
  // Nothing the overview does not show: no tab.
  return own.length === 0 ? [] : [...own.filter(isMutual), ...groups, ...own.filter(isOneWay)];
}

const isHolding = (key: string): boolean => key === HOLDS || key === HELD_BY;
const isMutual = (group: PageLinkGroup): boolean => MUTUAL.has(group.key);
const isOneWay = (group: PageLinkGroup): boolean => !MUTUAL.has(group.key);

/** How many pages a list of groups names, each counted once per group. */
export function linkCount(groups: readonly PageLinkGroup[]): number {
  return groups.reduce((sum, group) => sum + group.items.length, 0);
}
