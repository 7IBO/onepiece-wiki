/**
 * The geometry of the chronology's scale, pure so it is tested alone: a
 * chapter or an episode `n` fills the slice from (n - 1) / scale to
 * n / scale of the track, so the first starts at 0 and the last ends at
 * 100 %.
 */

/** Round marks on the scale: the first, a few even steps, the last, never two touching. */
export function scaleMarks(scale: number): readonly number[] {
  const steps = [10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const step = steps.find((candidate) => scale / candidate <= 5) ?? 1000;
  const out = [1];
  for (let n = step; scale - n >= step * 0.8; n += step) out.push(n);
  if (scale > 1) out.push(scale);
  return out;
}

/** Where a mark sits on the track, as a share of it. */
export function markAt(n: number, scale: number): number {
  return n <= 1 ? 0 : Math.min(1, n / scale);
}

/** The bar of a stretch, as shares of the track: never past its end, never empty. */
export function barOf(
  from: number,
  to: number,
  scale: number,
): { readonly left: number; readonly width: number; } {
  const start = Math.min(Math.max(from, 1), scale);
  const end = Math.min(Math.max(to, start), scale);
  return { left: (start - 1) / scale, width: (end - start + 1) / scale };
}

export function percent(share: number): string {
  return `${Math.round(share * 10000) / 100}%`;
}
