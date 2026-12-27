/**
 * The derived rows of a page's box: what a chapter, an episode, an arc,
 * a saga, a volume or a crew IS, read off its links rather than stored
 * (docs/design.md, « Les autres fiches »). Each row comes from the
 * page's template and its `part-of-*` and `adapted-by` edges, so a type
 * that gains such a relation gets its rows with no change here; a page
 * without them gets none (ADR-091).
 */
import * as db from './db.ts';
import type { EntityRow, RelationRow } from './db.ts';
import type { EntityChip, SourceItemView, TemplateView } from './views.ts';

/** Where an item stands in its container: « 1ᵉʳ chapitre sur 27 ». */
export type FactRankView = {
  readonly n: number;
  /** Null while the reader has not reached the container's end: its length would tell. */
  readonly of: number | null;
  /** The type of the item counted, and its noun in lower case. */
  readonly type: string;
  readonly noun: string;
};

export type FactView = {
  readonly key: string;
  readonly label: string;
  /** Pages the row names, shown as links. */
  readonly links: readonly EntityChip[];
  /** How many, when the row counts rather than names. */
  readonly count: number | null;
  /** The first and the last of what it counts: « ch. 69 à ch. 95 ». */
  readonly span: { readonly from: EntityChip; readonly to: EntityChip; } | null;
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

function nounOf(type: string, ctx: FactContext): { type: string; noun: string; } {
  return { type, noun: ctx.label(type).toLocaleLowerCase() };
}

function fact(key: string, label: string, rest: Partial<FactView>): FactView {
  return { key, label, links: [], count: null, span: null, rank: null, consumes: null, ...rest };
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
    rows.push(fact(position.chip.type, ctx.label(position.chip.type), {
      links: [position.chip],
      rank: index < 0 ? null : {
        n: index + 1,
        of: completeCount(position.chip.id, position.items),
        ...nounOf(position.items[index]?.chip.type ?? position.chip.type, ctx),
      },
    }));
  }
  for (const key of ['adapted-by', 'adapted-by.inverse']) {
    const matching = edges.filter((edge) => edge.relation_type === key);
    const links = matching.flatMap((edge) => {
      const target = db.getEntityById(edge.target_entity_id);
      return target === null || !ctx.visible(target) ? [] : [target];
    }).sort((a, b) => (ctx.ordinal(a) ?? 0) - (ctx.ordinal(b) ?? 0)).map(ctx.chip);
    const first = matching[0];
    if (first === undefined || links.length === 0) continue;
    rows.push(fact(key, ctx.edgeLabel(first), { links, consumes: key }));
  }
  return rows;
}

/**
 * The container's length, but only once the reader has seen all of it:
 * an arc still running at their position does not say how long it lasts.
 */
function completeCount(containerId: string, visible: readonly SourceItemView[]): number | null {
  const type = visible[0]?.chip.type;
  if (type === undefined) return null;
  let total = 0;
  for (const edge of db.listRelationsFrom(containerId)) {
    if (!edge.is_inferred || !edge.relation_type.startsWith(PART_OF)) continue;
    if (db.getEntityById(edge.target_entity_id)?.type === type) total += 1;
  }
  return total === visible.length ? total : null;
}

/** First and last of an ordered run, or null when it has no ends. */
function spanOf(items: readonly EntityRow[], ctx: FactContext): FactView['span'] {
  const sorted = [...items].sort((a, b) => (ctx.ordinal(a) ?? 0) - (ctx.ordinal(b) ?? 0));
  const from = sorted[0];
  const to = sorted.at(-1);
  return from === undefined || to === undefined || from === to
    ? null
    : { from: ctx.chip(from), to: ctx.chip(to) };
}

/**
 * A container's rows: what it sits in (an arc's saga, with its rank),
 * how much it holds, and the other containers its items sit in (an
 * arc's volumes, a volume's arcs).
 */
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
    const siblings = db.listRelationsFrom(parent.id).flatMap((sibling) => {
      if (sibling.relation_type !== `${edge.relation_type}.inverse`) return [];
      const target = db.getEntityById(sibling.target_entity_id);
      return target === null || target.type !== row.type ? [] : [target];
    }).sort((a, b) => (ctx.ordinal(a) ?? 0) - (ctx.ordinal(b) ?? 0));
    const seen = siblings.filter(ctx.visible);
    const index = seen.findIndex((sibling) => sibling.id === row.id);
    rows.push(fact(parent.type, ctx.label(parent.type), {
      links: [ctx.chip(parent)],
      rank: index < 0
        ? null
        : {
          n: index + 1,
          of: seen.length === siblings.length ? seen.length : null,
          ...nounOf(row.type, ctx),
        },
      consumes: edge.relation_type,
    }));
  }
  const others = new Map<string, Map<string, EntityRow>>();
  for (const group of template.groups) {
    const items = group.items.flatMap((item) => {
      const target = db.getEntityById(item.chip.id);
      return target === null ? [] : [target];
    });
    rows.push(fact(`holds:${group.type}`, group.label, {
      count: items.length,
      span: spanOf(items, ctx),
    }));
    for (const item of items) {
      for (const edge of db.listRelationsFrom(item.id)) {
        if (edge.is_inferred || !edge.relation_type.startsWith(PART_OF)) continue;
        if (!ctx.edgeVisible(edge)) continue;
        const target = db.getEntityById(edge.target_entity_id);
        if (target === null || target.type === row.type || !ctx.visible(target)) continue;
        const bucket = others.get(target.type) ?? new Map<string, EntityRow>();
        bucket.set(target.id, target);
        others.set(target.type, bucket);
      }
    }
  }
  for (const [type, bucket] of others) {
    const items = [...bucket.values()];
    const span = items.length > 2 ? spanOf(items, ctx) : null;
    rows.push(fact(`across:${type}`, items.length === 1 ? ctx.label(type) : ctx.plural(type), {
      links: span === null ? sortedChips(items, ctx) : [],
      count: span === null ? null : items.length,
      span,
    }));
  }
  return rows;
}

function sortedChips(items: readonly EntityRow[], ctx: FactContext): EntityChip[] {
  return [...items].sort((a, b) => (ctx.ordinal(a) ?? 0) - (ctx.ordinal(b) ?? 0)).map(ctx.chip);
}

/** A crew's size at the reader's position. */
function crewFacts(
  edges: readonly RelationRow[],
  template: Extract<TemplateView, { kind: 'crew'; }>,
  ctx: FactContext,
): FactView[] {
  const edge = edges.find((candidate) => candidate.relation_type === 'member-of.inverse');
  if (edge === undefined || template.members.length === 0) return [];
  return [fact('members', ctx.edgeLabel(edge), { count: template.members.length })];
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
