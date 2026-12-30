import { describe, expect, test } from 'bun:test';
import type { EntityChip } from '../../../server/views';
import {
  buildLinkGraph as build,
  GRAPH_MAX,
  type LinkGraph,
  type NeighbourLink,
} from '../link-graph';
import { boxSize, FRAME } from '../link-route';
import type { PageLinkGroup } from '../page-links';

const buildLinkGraph = (groups: readonly PageLinkGroup[], links: readonly NeighbourLink[]) =>
  build(groups, links, 'Monkey D. Luffy');
const chip = (id: string): EntityChip => ({
  id: `character:${id}`,
  type: 'character',
  urlSegment: 'characters',
  typeLabel: 'Character',
  slug: id,
  name: id,
});
const group = (key: string, ids: readonly string[]): PageLinkGroup => ({
  key,
  label: key,
  items: ids.map((id) => ({
    target: chip(id),
    image: null,
    detail: null,
    since: null,
    until: null,
  })),
});
const many = (n: number): readonly PageLinkGroup[] => [
  group('first', ['n0']),
  group('second', Array.from({ length: n - 1 }, (_, i) => `n${i + 1}`)),
];
const link = (from: string, to: string) => ({
  from: `character:${from}`,
  to: `character:${to}`,
  label: 'Knows',
});
function drawn(graph: LinkGraph | null): LinkGraph {
  if (graph === null) throw new Error('expected a map');
  return graph;
}

describe('buildLinkGraph', () => {
  test('draws nothing the list says as well', () => {
    expect(buildLinkGraph([], [])).toBeNull();
    expect(buildLinkGraph(many(2), [])).toBeNull();
    expect(buildLinkGraph([group('one', ['a', 'b', 'c'])], [])).toBeNull();
    expect(buildLinkGraph([group('one', ['a', 'b', 'c'])], [link('a', 'b')])).not.toBeNull();
  });

  test('a page linked twice stands once, under both relations', () => {
    const graph = drawn(buildLinkGraph([group('x', ['a', 'b']), group('y', ['a', 'c'])], []));
    expect(graph.nodes.map((node) => [node.target.slug, node.label])).toEqual([
      ['a', 'x, y'],
      ['b', 'x'],
      ['c', 'y'],
    ]);
  });

  test('holds a dozen names and counts the others', () => {
    const graph = drawn(buildLinkGraph(many(GRAPH_MAX + 3), []));
    expect(graph.nodes).toHaveLength(GRAPH_MAX);
    expect(graph.left).toBe(3);
  });

  test('two names on one side never overlap, whatever their number', () => {
    // A name on two lines under its relation: 18 px a line, 10 px of padding.
    const tallest = 3 * 18 + 10;
    for (let n = 3; n <= GRAPH_MAX; n += 1) {
      const { nodes, height } = drawn(buildLinkGraph(many(n), []));
      for (const side of ['left', 'right'] as const) {
        const rows = nodes.filter((node) => node.side === side).map((node) => node.y).sort((a, b) =>
          a - b
        );
        rows.slice(1).forEach((y, i) => {
          expect((y - (rows[i] ?? 0)) * height / 100).toBeGreaterThanOrEqual(tallest);
        });
      }
      for (const node of nodes) {
        // Beside the middle row, the name in the centre has its own column.
        if (node.side === 'top' || node.side === 'bottom') {
          expect(Math.abs(node.y - 50) * height / 100).toBeGreaterThanOrEqual(tallest);
        }
      }
    }
  });

  test('one dashed line per pair, none to a page outside the frame', () => {
    const graph = drawn(
      buildLinkGraph(many(4), [link('n1', 'n2'), link('n2', 'n1'), link('n1', 'z')]),
    );
    expect(graph.chords).toHaveLength(1);
    expect(graph.between).toHaveLength(2);
    expect(graph.spokes).toHaveLength(4);
  });

  test('no line passes under a name it does not join, or leaves the frame', () => {
    const under: string[] = [];
    for (const long of [false, true]) {
      const name = (i: number) => (long ? `a-name-that-takes-two-lines-${i}` : `Nami ${i}`);
      // A frame full of names on two lines leaves some pairs no clear way: the least bad is kept.
      for (let n = 3; n <= (long ? 7 : GRAPH_MAX); n += 1) {
        const groups = [
          group('first', [name(0)]),
          group('second', Array.from({ length: n - 1 }, (_, i) => name(i + 1))),
        ];
        const pairs: [number, number][] = [];
        for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) pairs.push([i, j]);
        const graph = drawn(buildLinkGraph(groups, pairs.map(([i, j]) => link(name(i), name(j)))));
        const lines = [
          ...graph.chords.map((d, i) => ({ d, ends: pairs[i] ?? [] })),
          ...graph.spokes.map((d, i) => ({ d, ends: [i] })),
        ];
        for (const { d, ends } of lines) {
          const [x0 = 0, y0 = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0] =
            (d.match(/-?[\d.]+/g) ?? []).map(Number);
          const hit = graph.nodes.some((node, index) => {
            if (ends.includes(index)) return false;
            const middle = node.side === 'top' || node.side === 'bottom';
            const size = boxSize(node.target.name, node.label, middle ? 264 : 168);
            const inset = node.inset / 100 * FRAME;
            const left = middle
              ? (FRAME - size.width) / 2
              : node.side === 'left'
              ? inset
              : FRAME - inset - size.width;
            for (let t = 0; t <= 1; t += 0.01) {
              const s = 1 - t;
              const x = s ** 3 * x0 + 3 * s * s * t * x1 + 3 * s * t * t * x2 + t ** 3 * x3;
              const y = s ** 3 * y0 + 3 * s * s * t * y1 + 3 * s * t * t * y2 + t ** 3 * y3;
              if (x < 0 || x > 100 || y < 0 || y > 100) return true;
              const px = x / 100 * FRAME - left;
              const py = (y - node.y) / 100 * graph.height;
              if (px > 0 && px < size.width && Math.abs(py) < size.height / 2) return true;
            }
            return false;
          });
          if (hit) under.push(`${long ? 'long' : 'short'} ${n}: ${ends.join('-')}`);
        }
      }
    }
    expect(under).toEqual([]);
  });
});
