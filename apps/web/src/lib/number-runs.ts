/**
 * A long list of numbered pages written as runs (« 1-60,62 »): what the
 * browser needs to draw a link per number, in a few bytes rather than a
 * few hundred per page.
 */
import type { SourceItemView } from '../../server/views';

/** The runs of a list, or null when a page is not addressed by its number or is lit. */
export function runsOf(items: readonly SourceItemView[]): string | null {
  const segment = items[0]?.chip.urlSegment;
  const runs: [number, number][] = [];
  for (const { number, chip, current } of items) {
    if (number === null || chip.slug !== String(number) || chip.urlSegment !== segment || current) {
      return null;
    }
    const last = runs.at(-1);
    if (last !== undefined && number === last[1] + 1) last[1] = number;
    else runs.push([number, number]);
  }
  return runs.map(([from, to]) => (from === to ? from : `${from}-${to}`)).join(',');
}

export function numbersOf(runs: string): readonly number[] {
  if (runs === '') return [];
  return runs.split(',').flatMap((run) => {
    const [from = 0, to = from] = run.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
}
