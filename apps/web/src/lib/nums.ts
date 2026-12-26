/**
 * A strip of numbers (the chapters of an arc, of a volume) shows at most
 * a window around the page's own number: Wano alone has 149 chapters,
 * two screens of buttons on a phone. The arc's page lists them all.
 */
export const NUMS_WINDOW = 24;

export function around<T extends { readonly current: boolean; }>(
  items: readonly T[],
  size: number = NUMS_WINDOW,
): readonly T[] {
  if (items.length <= size) return items;
  const here = Math.max(0, items.findIndex((item) => item.current));
  const start = Math.min(Math.max(0, here - Math.floor(size / 2)), items.length - size);
  return items.slice(start, start + size);
}
