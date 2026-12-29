/**
 * How a line of the link map runs from one name to another without
 * passing under a third (docs/design-system.md, « Link map »). Each line
 * is tried straight, then bent through a grid of points, and the
 * shortest one that stays clear is kept. Boxes are worked out in the
 * narrowest frame the page gives the map: in a wider one they only take
 * a smaller share of it, so a line that is clear here stays clear.
 */
export type Point = { readonly x: number; readonly y: number; };

export type Box = {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
};

/** The narrowest frame that shows the map, in pixels (globals.css, `.lay`). */
export const FRAME = 540;
/** Pixels kept between a line and a name it does not join. */
const CLEAR = 3;
/** Pixels of a line that must show between the names it joins. */
const SEEN = 36;
const STEPS = 40;
/** The average width of a letter, on the wide side: a box is never thought too small. */
const LETTER = 7.6;
const PADDING = 24;

/** The room a name takes under its relation: 18 px a line, two lines at most. */
export function boxSize(
  name: string,
  label: string,
  widest: number,
): { readonly width: number; readonly height: number; } {
  const room = widest - PADDING;
  const text = name.length * LETTER;
  const lines = (text > room ? 2 : 1) + (label === '' ? 0 : 1);
  return {
    width: Math.min(widest, Math.max(text, label.length * LETTER) + PADDING),
    height: Math.max(48, lines * 18 + 10),
  };
}

type Curve = readonly [Point, Point, Point, Point];

function at([a, b, c, d]: Curve, t: number): Point {
  const s = 1 - t;
  const mix = (p: number, q: number, r: number, z: number): number =>
    s * s * s * p + 3 * s * s * t * q + 3 * s * t * t * r + t * t * t * z;
  return { x: mix(a.x, b.x, c.x, d.x), y: mix(a.y, b.y, c.y, d.y) };
}

const inside = (p: Point, box: Box, margin: number): boolean =>
  p.x > box.left - margin && p.x < box.right + margin
  && p.y > box.top - margin && p.y < box.bottom + margin;

/** Pixels of the line under a name it does not join, its length, and what shows of it. */
function measure(curve: Curve, ends: readonly Box[], others: readonly Box[]): {
  readonly under: number;
  readonly length: number;
  readonly seen: number;
} {
  let under = 0;
  let length = 0;
  let seen = 0;
  let last = curve[0];
  for (let step = 1; step <= STEPS; step += 1) {
    const next = at(curve, step / STEPS);
    const part = Math.hypot(next.x - last.x, next.y - last.y);
    length += part;
    if (others.some((box) => inside(next, box, CLEAR))) under += part;
    else if (!ends.some((box) => inside(next, box, 0))) seen += part;
    last = next;
  }
  return { under, length, seen };
}

/** The bends tried, none of which leaves the frame. */
function* bends(a: Point, b: Point, height: number): Generator<Curve> {
  yield [a, a, b, b];
  for (let x = 0; x <= 20; x += 1) {
    const cx = FRAME * x / 20;
    // Out of each name at its own height, then along a column.
    yield [a, { x: cx, y: a.y }, { x: cx, y: b.y }, b];
    if (x % 2 !== 0) continue;
    for (let y = 0; y <= 10; y += 1) {
      const point = { x: cx, y: height * y / 10 };
      yield [a, point, point, b];
    }
  }
}

const figure = (n: number): string => String(Math.round(n * 10) / 10);

/** The line from `a` to `b`, in pixels, as an SVG path in a 100 by 100 box. */
export function route(
  a: Point,
  b: Point,
  height: number,
  ends: readonly Box[],
  others: readonly Box[],
): string {
  let best: Curve = [a, a, b, b];
  let lowest = Number.POSITIVE_INFINITY;
  for (const curve of bends(a, b, height)) {
    const { under, length, seen } = measure(curve, ends, others);
    const cost = under * 1000 + Math.max(0, SEEN - seen) * 20 + length;
    if (cost < lowest) {
      lowest = cost;
      best = curve;
    }
  }
  const [start, ...rest] = best.map((p) =>
    `${figure(p.x / FRAME * 100)} ${figure(p.y / height * 100)}`
  );
  return `M${start}C${rest.join(' ')}`;
}
