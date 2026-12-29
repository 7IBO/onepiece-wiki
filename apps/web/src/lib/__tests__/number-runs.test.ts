import { describe, expect, test } from 'bun:test';
import type { SourceItemView } from '../../../server/views';
import { frenchSpaces, t } from '../chrome';
import { numbersOf, runsOf } from '../number-runs';

const item = (n: number, over: Partial<SourceItemView> = {}): SourceItemView => ({
  chip: {
    id: `manga-chapter:${n}`,
    type: 'manga-chapter',
    urlSegment: 'chapters',
    typeLabel: 'Chapter',
    slug: String(n),
    name: `Chapter ${n}`,
  },
  number: n,
  current: false,
  ...over,
} as SourceItemView);

describe('number runs', () => {
  test('a list comes back whole, in its order', () => {
    const numbers = [1, 2, 3, 7, 9, 10, 5];
    const runs = runsOf(numbers.map((n) => item(n)));
    expect(runs).toBe('1-3,7,9-10,5');
    expect(numbersOf(runs ?? '')).toEqual(numbers);
    expect(numbersOf('')).toEqual([]);
  });

  test('a page the number does not address, or a lit one, keeps the full strip', () => {
    expect(runsOf([item(1), item(2, { number: null })])).toBeNull();
    expect(runsOf([item(1), item(2, { current: true })])).toBeNull();
  });
});

describe('French spacing', () => {
  test('no line can start with a colon or a question mark', () => {
    expect(frenchSpaces('Où : « ici » ?')).toBe('Où\u00a0: «\u00a0ici\u00a0»\u00a0?');
    expect(t('fr', 'labelled')).toContain('\u00a0:');
    expect(t('en', 'labelled')).toBe('{label}: {value}');
  });
});
