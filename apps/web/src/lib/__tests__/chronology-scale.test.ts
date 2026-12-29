import { describe, expect, test } from 'bun:test';
import { barOf, markAt, percent, scaleMarks } from '../chronology-scale';

describe('the scale of the chronology', () => {
  test('round marks, the first and the last, never two touching', () => {
    expect(scaleMarks(1043)).toEqual([1, 250, 500, 750, 1043]);
    // 1000 would sit 192 chapters from 1192, under a step of 250.
    expect(scaleMarks(1192)).toEqual([1, 250, 500, 750, 1192]);
    expect(scaleMarks(500)).toEqual([1, 100, 200, 300, 400, 500]);
    expect(scaleMarks(7)).toEqual([1, 7]);
  });

  test('a scale of one chapter has one mark, at the start', () => {
    expect(scaleMarks(1)).toEqual([1]);
    expect(markAt(1, 1)).toBe(0);
  });

  test('a bar fills its chapters, from the first slice to the last', () => {
    expect(barOf(1, 7, 1043)).toEqual({ left: 0, width: 7 / 1043 });
    expect(barOf(909, 1043, 1043).left + barOf(909, 1043, 1043).width).toBeCloseTo(1);
    // Past the scale, the bar stops at its end.
    expect(barOf(1000, 1200, 1043).left + barOf(1000, 1200, 1043).width).toBeCloseTo(1);
    expect(percent(0.5)).toBe('50%');
  });
});
