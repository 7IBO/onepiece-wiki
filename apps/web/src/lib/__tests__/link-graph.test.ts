import { describe, expect, test } from 'bun:test';
import type { EntityChip } from '../../../server/views';
import { buildLinkGraph, GRAPH_MAX, type LinkGraph } from '../link-graph';
import type { PageLinkGroup } from '../page-links';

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
  items: ids.map((id) => ({ target: chip(id), image: null, detail: null, since: null })),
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
});
