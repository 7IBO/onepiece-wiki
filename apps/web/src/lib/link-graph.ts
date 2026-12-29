/**
 * The map of a page's links: the page in the middle, its neighbours
 * around it, clockwise from the top in the order of the list, and a
 * dashed line between two neighbours linked to each other. Positions are
 * worked out here, on the server, in percent of the frame: the neighbours
 * stand on even rows, one at the top, one at the bottom when they are an
 * even number, the others down each side, so no two names ever overlap.
 */
import type { EntityChip } from '../../server/views';
import { type Box, boxSize, FRAME, type Point, route } from './link-route';
import type { PageLinkGroup } from './page-links';

/** Two neighbours linked to each other. */
export type NeighbourLink = { readonly from: string; readonly to: string; readonly label: string; };

export type GraphSide = 'top' | 'right' | 'bottom' | 'left';

export type GraphNode = {
  readonly target: EntityChip;
  /** The relations that lead there, as the list names them. */
  readonly label: string;
  readonly side: GraphSide;
  /** The row's height in the frame, in percent. */
  readonly y: number;
  /** How far the name stands from its side of the frame, in percent. */
  readonly inset: number;
};

export type LinkGraph = {
  readonly nodes: readonly GraphNode[];
  /** Neighbours the frame has no room for. */
  readonly left: number;
  /** Its height in pixels: every row keeps room for a name on two lines. */
  readonly height: number;
  /** Lines from the page, then between neighbours, as SVG paths in a 100 by 100 box. */
  readonly spokes: readonly string[];
  readonly chords: readonly string[];
  readonly between: readonly NeighbourLink[];
};

/** Names the frame holds: past it, the list alone names them. */
export const GRAPH_MAX = 12;
/** Under this many links, the list says it better. */
const GRAPH_MIN = 3;
const FIRST_ROW = 8;
const LAST_ROW = 92;
/** How far the first and last rows stand in from the sides: it rounds the ring. */
const ROUND = 12;
/** From a name's edge to where its line ends, under the name. */
const REACH = 6;
/** The widest a name goes, in pixels: down a side or in the middle, then alone on its row. */
const NARROW = 168;
const WIDE = 264;

/** The pages around this one, each once, with the relations that lead there. */
export function neighboursOf(
  groups: readonly PageLinkGroup[],
): readonly { readonly target: EntityChip; readonly label: string; }[] {
  const byId = new Map<string, { target: EntityChip; labels: string[]; }>();
  for (const group of groups) {
    for (const { target } of group.items) {
      const known = byId.get(target.id);
      if (known === undefined) byId.set(target.id, { target, labels: [group.label] });
      else if (!known.labels.includes(group.label)) known.labels.push(group.label);
    }
  }
  return [...byId.values()].map(({ target, labels }) => ({ target, label: labels.join(', ') }));
}

function place(index: number, count: number): Pick<GraphNode, 'side' | 'y' | 'inset'> {
  const even = count % 2 === 0;
  const aside = Math.floor((count - 1) / 2);
  const last = aside + (even ? 1 : 0);
  const at = (row: number): number => FIRST_ROW + (LAST_ROW - FIRST_ROW) * row / last;
  if (index === 0) return { side: 'top', y: FIRST_ROW, inset: 50 };
  if (even && index === aside + 1) return { side: 'bottom', y: LAST_ROW, inset: 50 };
  const right = index <= aside;
  const y = at(right ? index : count - index);
  const bend = (y - 50) / (LAST_ROW - 50);
  return { side: right ? 'right' : 'left', y, inset: ROUND * bend * bend };
}

/** A name's box in the narrowest frame, in pixels. */
function boxOf(
  node: Pick<GraphNode, 'label' | 'side' | 'y' | 'inset'> & { readonly name: string; },
  height: number,
): Box {
  const { side, name, label } = node;
  const size = boxSize(name, label, side === 'top' || side === 'bottom' ? WIDE : NARROW);
  const inset = node.inset / 100 * FRAME;
  const middle = node.y / 100 * height;
  const left = side === 'left'
    ? inset
    : side === 'right'
    ? FRAME - inset - size.width
    : (FRAME - size.width) / 2;
  return {
    left,
    right: left + size.width,
    top: middle - size.height / 2,
    bottom: middle + size.height / 2,
  };
}

/** Where a line ends, under the name: close to its side, which holds in a wider frame too. */
function anchor(node: GraphNode, height: number): Point {
  const y = node.y / 100 * height;
  if (node.side === 'left') return { x: (node.inset + REACH) / 100 * FRAME, y };
  if (node.side === 'right') return { x: (100 - node.inset - REACH) / 100 * FRAME, y };
  return { x: FRAME / 2, y };
}

/**
 * The map, or null when it would say no more than the list: too few
 * neighbours, or a single relation and no link among them.
 */
export function buildLinkGraph(
  groups: readonly PageLinkGroup[],
  links: readonly NeighbourLink[],
  name: string,
): LinkGraph | null {
  const all = neighboursOf(groups);
  if (all.length < GRAPH_MIN) return null;
  const shown = all.slice(0, GRAPH_MAX);
  const nodes = shown.map((entry, index): GraphNode => ({
    ...entry,
    ...place(index, shown.length),
  }));
  const height = Math.max(300, 120 + (Math.floor(shown.length / 2) + 1) * 60);
  const boxes = nodes.map((node) => boxOf({ ...node, name: node.target.name }, height));
  const centre = boxOf({ name, label: '', side: 'left', y: 50, inset: 0 }, height);
  const shift = (FRAME - centre.right) / 2;
  const me: Box = { ...centre, left: shift, right: shift + centre.right };
  const at = new Map(nodes.map((node, index) => [node.target.id, index]));
  const line = (from: number | null, to: number): string => {
    const ends = [from === null ? me : boxes[from], boxes[to]].filter((box) => box !== undefined);
    const start = from === null ? undefined : nodes[from];
    const end = nodes[to];
    return route(
      start === undefined ? { x: FRAME / 2, y: height / 2 } : anchor(start, height),
      end === undefined ? { x: FRAME / 2, y: height / 2 } : anchor(end, height),
      height,
      ends,
      [me, ...boxes].filter((box) => !ends.includes(box)),
    );
  };
  const pairs = new Set<string>();
  const between: NeighbourLink[] = [];
  const chords: string[] = [];
  for (const link of links) {
    const a = at.get(link.from);
    const b = at.get(link.to);
    const pair = [link.from, link.to].sort().join(' ');
    if (a === undefined || b === undefined || link.from === link.to) continue;
    between.push(link);
    if (pairs.has(pair)) continue;
    pairs.add(pair);
    chords.push(line(a, b));
  }
  if (groups.length < 2 && chords.length === 0) return null;
  return {
    nodes,
    left: all.length - shown.length,
    height,
    spokes: nodes.map((_, index) => line(null, index)),
    chords,
    between,
  };
}
