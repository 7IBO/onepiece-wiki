import { describe, expect, it } from 'bun:test';
import { around } from '../nums';

const strip = (length: number, current: number): readonly { n: number; current: boolean; }[] =>
  Array.from({ length }, (_, n) => ({ n, current: n === current }));

describe('around', () => {
  it('keeps a short strip whole', () => {
    expect(around(strip(8, 3))).toHaveLength(8);
  });

  it('centres a long strip on the current number', () => {
    const shown = around(strip(149, 100), 24).map((item) => item.n);
    expect(shown).toHaveLength(24);
    expect(shown[0]).toBe(88);
    expect(shown).toContain(100);
  });

  it('stops at both ends', () => {
    expect(around(strip(149, 2), 24)[0]?.n).toBe(0);
    expect(around(strip(149, 148), 24).at(-1)?.n).toBe(148);
  });

  it('starts at the beginning when no number is current', () => {
    expect(around(strip(149, -1), 24)[0]?.n).toBe(0);
  });
});
