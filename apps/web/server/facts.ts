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
import { CURSOR_AXES } from './progress.ts';
import type { EntityChip, TemplateView } from './views.ts';

/** Where a page stands in what holds it: « 1ᵉʳ chapitre sur 27 ». */
export type FactRankView = {
  readonly n: number;
  /** Null until the container is over at the reader's position: its length would tell. */
  readonly of: number | null;
  /** The type counted, and its label, for the noun. */
  readonly type: string;
  readonly typeLabel: string;
  /** The type of what holds it (« de la saga »). */
  readonly parentType: string;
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
  /** Pages the row names and links. */
  readonly links: readonly EntityChip[];
  /** How many, and of which type, when the row counts. */
  readonly count: number | null;
  readonly countType: string | null;
  /** True when the count is the whole, false when it stops at the reader's position. */
  readonly complete: boolean;
  /** The first and the last of what it counts, by their order. */
  readonly span: FactSpanView | null;
  readonly rank: FactRankView | null;
  /** The relation the row shows in full, withheld from the page's other blocks. */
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
/** Past this many, a run of numbered pages reads as a span. */
const MAX_LINKS = 4;
/** The types a reading position is made of: what a container finally counts. */
const LEAF_TYPES: ReadonlySet<string> = new Set(CURSOR_AXES.map((entry) => entry.sourceType));

function fact(key: string, label: string, rest: Partial<FactView>): FactView {
  return {
    key,
    label,
    links: [],
    count: null,
    countType: null,
    complete: true,
    span: null,
    rank: null,
    consumes: null,
    ...rest,
  };
}

// The artifact never changes at runtime (CLAUDE.md), so what does not
// depend on the reader's position is read once per artifact, keyed on its
// path like `entry.ts`: the tests point some suites at a copy. The path is
// checked once per page, in `buildFacts`.
let memoPath: string | null = null;
const childMemo = new Map<string, readonly EntityRow[]>();
const partOfMemo = new Map<string, readonly RelationRow[]>();
const ordinalMemo = new Map<string, number | null>();
const siblingMemo = new Map<string, readonly (readonly [number, EntityRow])[]>();

function memoFresh(): void {
  const path = db.resolveDbPath();
  if (path === memoPath) return;
  memoPath = path;
  childMemo.clear();
  partOfMemo.clear();
  ordinalMemo.clear();
  siblingMemo.clear();
}

function ordinalOf(row: EntityRow, ctx: FactContext): number | null {
  const cached = ordinalMemo.get(row.id);
  if (cached !== undefined) return cached;
  const n = ctx.ordinal(row);
  ordinalMemo.set(row.id, n);
  return n;
}

/** The pages a container holds (its inferred `part-of-*` inverses), whatever the position. */
function children(containerId: string): readonly EntityRow[] {
  const cached = childMemo.get(containerId);
  if (cached !== undefined) return cached;
  const rows = db.listRelationsFrom(containerId)
    .filter((edge) => edge.is_inferred && edge.relation_type.startsWith(PART_OF))
    .flatMap((edge) => {
      const row = db.getEntityById(edge.target_entity_id);
      return row === null ? [] : [row];
    });
  childMemo.set(containerId, rows);
  return rows;
}

function childrenOf(containerId: string, type: string): EntityRow[] {
  return children(containerId).filter((row) => row.type === type);
}

/** The containers a page sits in (its own `part-of-*` edges). */
function containersOf(id: string): readonly RelationRow[] {
  const cached = partOfMemo.get(id);
  if (cached !== undefined) return cached;
  const edges = db.listRelationsFrom(id).filter((edge) =>
    !edge.is_inferred && edge.relation_type.startsWith(PART_OF)
  );
  partOfMemo.set(id, edges);
  return edges;
}

/**
 * A container is over at the reader's position once one of its type with
 * a higher number has begun there, not only the next: a manga reader
 * never meets an arc that opens in the anime. Until then, even with every
 * page the data holds read, it may still be running: its length is not
 * given, and the last one published never is.
 */
function isOver(row: EntityRow, ctx: FactContext): boolean {
  const n = ordinalOf(row, ctx);
  if (n === null) return false;
  let siblings = siblingMemo.get(row.type);
  if (siblings === undefined) {
    siblings = db.listEntitiesByType(row.type)
      .flatMap((sibling) => {
        const m = ordinalOf(sibling, ctx);
        return m === null ? [] : [[m, sibling] as const];
      })
      .sort((a, b) => a[0] - b[0]);
    siblingMemo.set(row.type, siblings);
  }
  return siblings.some(([m, sibling]) => m > n && ctx.visible(sibling));
}

/** First and last of a run by number, or null when it has no two ends or a number is missing. */
function spanOf(rows: readonly EntityRow[], ctx: FactContext): FactSpanView | null {
  if (rows.length < 2) return null;
  const numbered: (readonly [number, EntityRow])[] = [];
  for (const row of rows) {
    const n = ordinalOf(row, ctx);
    if (n === null) return null;
    numbered.push([n, row]);
  }
  numbered.sort((a, b) => a[0] - b[0]);
  const from = numbered[0];
  const to = numbered.at(-1);
  if (from === undefined || to === undefined) return null;
  const contiguous = numbered.every(([n], i) => i === 0 || n === (numbered[i - 1]?.[0] ?? 0) + 1);
  return { from: ctx.chip(from[1]), to: ctx.chip(to[1]), contiguous };
}

/** Pages in their order, as the chips a row lists. */
function ordered(rows: readonly EntityRow[], ctx: FactContext): EntityChip[] {
  return [...rows]
    .sort((a, b) => (ordinalOf(a, ctx) ?? 0) - (ordinalOf(b, ctx) ?? 0))
    .map((row) => ctx.chip(row));
}

/** A source's volume and arc, each with its rank there. */
function positionFacts(
  template: Extract<TemplateView, { kind: 'source'; }>,
  ctx: FactContext,
): FactView[] {
  const rows: FactView[] = [];
  for (const position of [template.volume, template.arc]) {
    if (position === null) continue;
    const index = position.items.findIndex((item) => item.current);
    const type = position.items[index]?.chip.type;
    const container = db.getEntityById(position.chip.id);
    if (container === null) continue;
    const total = type === undefined ? 0 : childrenOf(container.id, type).length;
    rows.push(fact(container.type, ctx.label(container.type), {
      links: [position.chip],
      rank: index < 0 || type === undefined ? null : {
        n: index + 1,
        of: total === position.items.length && isOver(container, ctx) ? total : null,
        type,
        typeLabel: ctx.label(type),
        parentType: container.type,
      },
    }));
  }
  return rows;
}

/**
 * The episodes a chapter is adapted in, or the chapters an episode
 * adapts, read off the page's edges, which come filtered to the reader's
 * position like every edge (WEB_APP.md, rule 5). Past four, a run reads as a span; one with gaps stays listed in full
 * on the page's tab.
 */
function adaptationFacts(
  edges: readonly RelationRow[],
  ctx: FactContext,
): FactView[] {
  const rows: FactView[] = [];
  for (const key of ['adapted-by', 'adapted-by.inverse']) {
    const matching = edges.filter((edge) => edge.relation_type === key);
    const first = matching[0];
    if (first === undefined) continue;
    const targets = matching.flatMap((edge) => {
      const target = db.getEntityById(edge.target_entity_id);
      return target === null || !ctx.visible(target) ? [] : [target];
    });
    if (targets.length === 0) continue;
    const span = targets.length > MAX_LINKS ? spanOf(targets, ctx) : null;
    rows.push(fact(key, ctx.edgeLabel(first), {
      links: span === null ? ordered(targets, ctx) : [],
      count: span === null ? null : targets.length,
      countType: targets[0]?.type ?? null,
      span,
      consumes: span === null || span.contiguous ? key : null,
    }));
  }
  return rows;
}

/**
 * A container's place among its siblings: « 5ᵉ arc de la saga ». Its
 * number in the whole ordered list is no spoiler; the list's length is
 * never given, the data cannot tell whether the parent still runs.
 */
function rankAmongSiblings(
  row: EntityRow,
  parent: EntityRow,
  ctx: FactContext,
): FactRankView | null {
  const own = ordinalOf(row, ctx);
  if (own === null) return null;
  const before = childrenOf(parent.id, row.type)
    .map((sibling) => ordinalOf(sibling, ctx))
    .filter((n): n is number => n !== null && n < own);
  return {
    n: before.length + 1,
    of: null,
    type: row.type,
    typeLabel: ctx.label(row.type),
    parentType: parent.type,
  };
}

/** What a container holds, down to the chapters and episodes a position is made of. */
function leavesOf(
  row: EntityRow,
  groups: Extract<TemplateView, { kind: 'container'; }>['groups'],
  ctx: FactContext,
): Map<string, { visible: EntityRow[]; total: number; }> {
  const leaves = new Map<string, { visible: EntityRow[]; total: number; }>();
  const add = (type: string, visible: EntityRow[], total: number): void => {
    const bucket = leaves.get(type) ?? { visible: [], total: 0 };
    bucket.visible.push(...visible);
    bucket.total += total;
    leaves.set(type, bucket);
  };
  for (const group of groups) {
    const middles = LEAF_TYPES.has(group.type) ? [row] : childrenOf(row.id, group.type);
    for (const middle of middles) {
      for (const type of LEAF_TYPES.has(group.type) ? [group.type] : LEAF_TYPES) {
        const all = childrenOf(middle.id, type);
        add(type, all.filter((leaf) => ctx.visible(leaf)), all.length);
      }
    }
  }
  return leaves;
}

/** The other containers its pages sit in: an arc's volumes, a volume's arcs. */
function acrossFacts(
  row: EntityRow,
  leaves: ReadonlyMap<string, { visible: EntityRow[]; total: number; }>,
  held: ReadonlySet<string>,
  complete: boolean,
  ctx: FactContext,
): FactView[] {
  const others = new Map<string, Set<string>>();
  for (const { visible } of leaves.values()) {
    for (const leaf of visible) {
      for (const edge of containersOf(leaf.id)) {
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
      return target === null || target.type === row.type || held.has(target.type)
          || !ctx.visible(target)
        ? []
        : [target];
    });
    const type = targets[0]?.type;
    if (type === undefined) return [];
    return [
      fact(`across:${type}`, targets.length === 1 ? ctx.label(type) : ctx.plural(type), {
        links: ordered(targets, ctx),
        count: targets.length,
        countType: type,
        complete,
        span: targets.length > 2 ? spanOf(targets, ctx) : null,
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
      rank: rankAmongSiblings(row, parent, ctx),
      consumes: edge.relation_type,
    }));
  }
  const over = isOver(row, ctx);
  const leaves = leavesOf(row, template.groups, ctx);
  let whole = over;
  for (const [type, { visible, total }] of leaves) {
    if (visible.length === 0) continue;
    const complete = over && visible.length === total;
    whole &&= complete;
    const only = visible.length === 1 ? visible[0] : undefined;
    rows.push(fact(`holds:${type}`, ctx.plural(type), {
      links: only === undefined ? [] : [ctx.chip(only)],
      count: visible.length,
      countType: type,
      complete,
      span: spanOf(visible, ctx),
    }));
  }
  const held = new Set(template.groups.map((group) => group.type));
  return [...rows, ...acrossFacts(row, leaves, held, whole, ctx)];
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
  memoFresh();
  switch (template.kind) {
    case 'source':
      return [...positionFacts(template, ctx), ...adaptationFacts(edges, ctx)];
    case 'container':
      return containerFacts(row, edges, template, ctx);
    case 'crew':
      return crewFacts(edges, template, ctx);
    default:
      return [];
  }
}
