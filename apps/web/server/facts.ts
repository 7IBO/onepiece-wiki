/**
 * The derived rows of a page's box: what a chapter, an episode, an arc,
 * a saga, a volume or a crew IS, read off its links rather than stored
 * (docs/WEB_APP.md, « The box »). Each row comes from the page's
 * template and its `part-of-*`, `adapted-by` and `member-of` edges: a
 * page without them gets none (ADR-091). Like `views.ts`, this module
 * is the presentation layer and may name those well-known relations.
 */
import * as db from './db.ts';
import type { EntityRow, RelationRow } from './db.ts';
import type { EntityChip, SourceItemView, TemplateView } from './views.ts';

/** Where a page stands in what holds it: « 1ᵉʳ chapitre sur 27 ». */
export type FactRankView = {
  readonly n: number;
  /** Null while the reader has not seen all of the container: its length would tell. */
  readonly of: number | null;
  /** The type counted, and its label, for the noun. */
  readonly type: string;
  readonly typeLabel: string;
};

export type FactSpanView = {
  readonly from: EntityChip;
  readonly to: EntityChip;
  /** False when numbers are missing in between (« entre le … et le … »). */
  readonly contiguous: boolean;
};

export type FactView = {
  readonly key: string;
  readonly label: string;
  /** Pages the row names. */
  readonly links: readonly EntityChip[];
  /** How many, when the row counts. */
  readonly count: number | null;
  /** True when the count is the whole, false when it stops at the reader's position. */
  readonly complete: boolean;
  /** The first and the last of what it counts, by their order. */
  readonly span: FactSpanView | null;
  readonly rank: FactRankView | null;
  /** The relation the row shows, withheld from the page's other blocks. */
  readonly consumes: string | null;
};

/** What the rows need from the view model, passed in so this module never imports it. */
export type FactContext = {
  readonly chip: (row: EntityRow) => EntityChip;
  readonly ordinal: (row: EntityRow) => number | null;
  readonly label: (type: string) => string;
  readonly plural: (type: string) => string;
  readonly edgeLabel: (edge: RelationRow) => string;
  readonly visible: (row: EntityRow) => boolean;
  readonly edgeVisible: (edge: RelationRow) => boolean;
};

const PART_OF = 'part-of-';
/** Past this many, a list of numbered pages reads as a span. */
const MAX_LINKS = 4;

function fact(key: string, label: string, rest: Partial<FactView>): FactView {
  return {
    key,
    label,
    links: [],
    count: null,
    complete: true,
    span: null,
    rank: null,
    consumes: null,
    ...rest,
  };
}

// The artifact never changes at runtime (CLAUDE.md), so what does not
// depend on the reader's position is read once per process.
const childCounts = new Map<string, number>();
const partOfEdges = new Map<string, readonly RelationRow[]>();

/** How many pages of a type a container holds, whatever the position. */
function childCount(containerId: string, type: string): number {
  const key = `${containerId}|${type}`;
  const cached = childCounts.get(key);
  if (cached !== undefined) return cached;
  let total = 0;
  for (const edge of db.listRelationsFrom(containerId)) {
    if (!edge.is_inferred || !edge.relation_type.startsWith(PART_OF)) continue;
    if (db.getEntityById(edge.target_entity_id)?.type === type) total += 1;
  }
  childCounts.set(key, total);
  return total;
}

/** The containers a page sits in (its own `part-of-*` edges). */
function containersOf(id: string): readonly RelationRow[] {
  const cached = partOfEdges.get(id);
  if (cached !== undefined) return cached;
  const edges = db.listRelationsFrom(id).filter((edge) =>
    !edge.is_inferred && edge.relation_type.startsWith(PART_OF)
  );
  partOfEdges.set(id, edges);
  return edges;
}

type Numbered = { readonly chip: EntityChip; readonly number: number | null; };

/** First and last of a run, or null when it has no two ends or a number is missing. */
function spanOf(items: readonly Numbered[]): FactSpanView | null {
  const sorted = [...items].sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const from = sorted[0];
  const to = sorted.at(-1);
  if (from === undefined || to === undefined || from === to) return null;
  if (sorted.some((item) => item.number === null)) return null;
  const contiguous = sorted.every((item, i) =>
    i === 0 || item.number === (sorted[i - 1]?.number ?? 0) + 1
  );
  return { from: from.chip, to: to.chip, contiguous };
}

function numbered(rows: readonly EntityRow[], ctx: FactContext): Numbered[] {
  return rows
    .map((row) => ({ chip: ctx.chip(row), number: ctx.ordinal(row) }))
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
}

/** The container's length, once the reader has seen all of it; null before. */
function wholeLength(
  containerId: string,
  type: string,
  visible: readonly SourceItemView[],
): number | null {
  const total = childCount(containerId, type);
  return total === visible.length ? total : null;
}

/** The rows of what this source sits in or is adapted into, in reading order. */
function sourceFacts(
  edges: readonly RelationRow[],
  template: Extract<TemplateView, { kind: 'source'; }>,
  ctx: FactContext,
): FactView[] {
  const rows: FactView[] = [];
  for (const position of [template.volume, template.arc]) {
    if (position === null) continue;
    const index = position.items.findIndex((item) => item.current);
    const type = position.items[index]?.chip.type;
    rows.push(fact(position.chip.type, ctx.label(position.chip.type), {
      links: [position.chip],
      rank: index < 0 || type === undefined ? null : {
        n: index + 1,
        of: wholeLength(position.chip.id, type, position.items),
        type,
        typeLabel: ctx.label(type),
      },
    }));
  }
  for (const key of ['adapted-by', 'adapted-by.inverse']) {
    const matching = edges.filter((edge) => edge.relation_type === key);
    const first = matching[0];
    if (first === undefined) continue;
    const items = numbered(
      matching.flatMap((edge) => {
        const target = db.getEntityById(edge.target_entity_id);
        return target === null || !ctx.visible(target) ? [] : [target];
      }),
      ctx,
    );
    if (items.length === 0) continue;
    const long = items.length > MAX_LINKS;
    rows.push(fact(key, ctx.edgeLabel(first), {
      links: items.map((item) => item.chip),
      count: long ? items.length : null,
      span: long ? spanOf(items) : null,
      consumes: key,
    }));
  }
  return rows;
}

/**
 * A container's place among its siblings: « 5ᵉ arc ». Its number in
 * the whole ordered list is no spoiler; the list's length would be as
 * long as the parent runs, which the data cannot tell, so it is never
 * given.
 */
function rankAmongSiblings(
  row: EntityRow,
  parentId: string,
  inverse: string,
  ctx: FactContext,
): FactRankView | null {
  const siblings = db.listRelationsFrom(parentId).flatMap((edge) => {
    if (edge.relation_type !== inverse) return [];
    const target = db.getEntityById(edge.target_entity_id);
    return target === null || target.type !== row.type ? [] : [ctx.ordinal(target) ?? 0];
  });
  const own = ctx.ordinal(row);
  if (own === null) return null;
  const n = siblings.filter((number) => number < own).length + 1;
  return { n, of: null, type: row.type, typeLabel: ctx.label(row.type) };
}

/** The containers the items of a container also sit in: an arc's volumes, a volume's arcs. */
function acrossFacts(
  row: EntityRow,
  groups: Extract<TemplateView, { kind: 'container'; }>['groups'],
  ctx: FactContext,
): FactView[] {
  const others = new Map<string, Set<string>>();
  for (const group of groups) {
    for (const item of group.items) {
      for (const edge of containersOf(item.chip.id)) {
        if (!ctx.edgeVisible(edge)) continue;
        const ids = others.get(edge.relation_type) ?? new Set<string>();
        ids.add(edge.target_entity_id);
        others.set(edge.relation_type, ids);
      }
    }
  }
  return [...others.values()].flatMap((ids) => {
    const targets = [...ids].flatMap((id) => {
      const target = db.getEntityById(id);
      return target === null || target.type === row.type || !ctx.visible(target) ? [] : [target];
    });
    const type = targets[0]?.type;
    if (type === undefined) return [];
    const items = numbered(targets, ctx);
    return [
      fact(`across:${type}`, items.length === 1 ? ctx.label(type) : ctx.plural(type), {
        links: items.map((item) => item.chip),
        count: items.length,
        span: items.length > 2 ? spanOf(items) : null,
      }),
    ];
  });
}

/** A container's rows: what it sits in, with its rank, then what it holds. */
function containerFacts(
  row: EntityRow,
  edges: readonly RelationRow[],
  template: Extract<TemplateView, { kind: 'container'; }>,
  ctx: FactContext,
): FactView[] {
  const rows: FactView[] = [];
  for (const edge of edges) {
    if (edge.is_inferred || !edge.relation_type.startsWith(PART_OF)) continue;
    const parent = db.getEntityById(edge.target_entity_id);
    if (parent === null || !ctx.visible(parent)) continue;
    rows.push(fact(parent.type, ctx.label(parent.type), {
      links: [ctx.chip(parent)],
      rank: rankAmongSiblings(row, parent.id, `${edge.relation_type}.inverse`, ctx),
      consumes: edge.relation_type,
    }));
  }
  for (const group of template.groups) {
    const count = group.items.length;
    rows.push(fact(`holds:${group.type}`, count === 1 ? ctx.label(group.type) : group.label, {
      count,
      complete: childCount(row.id, group.type) === count,
      span: spanOf(group.items),
    }));
  }
  return [...rows, ...acrossFacts(row, template.groups, ctx)];
}

/** A crew's size at the reader's position. */
function crewFacts(
  edges: readonly RelationRow[],
  template: Extract<TemplateView, { kind: 'crew'; }>,
  ctx: FactContext,
): FactView[] {
  const edge = edges.find((candidate) => candidate.relation_type === 'member-of.inverse');
  if (edge === undefined || template.members.length === 0) return [];
  return [
    fact('members', ctx.edgeLabel(edge), { count: template.members.length, complete: false }),
  ];
}

export function buildFacts(
  row: EntityRow,
  edges: readonly RelationRow[],
  template: TemplateView,
  ctx: FactContext,
): readonly FactView[] {
  switch (template.kind) {
    case 'source':
      return sourceFacts(edges, template, ctx);
    case 'container':
      return containerFacts(row, edges, template, ctx);
    case 'crew':
      return crewFacts(edges, template, ctx);
    default:
      return [];
  }
}
