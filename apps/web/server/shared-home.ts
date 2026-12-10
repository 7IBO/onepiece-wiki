/**
 * The home page the CDN shares (ADR-135) reaches readers whose cursor
 * it ignores, since Vercel's cache key leaves cookies out. Counted
 * without a cursor, the type tiles and totals would tell a reader at
 * chapter 100 that 1193 chapters exist, which the home page refuses
 * to do. So that copy carries no count and no type at all; the browser
 * fetches them once the page has hydrated, with its own cookies.
 */
import type { HomeView } from './views';

export function withholdCorpusCounts(view: HomeView): HomeView {
  return { ...view, groups: [], totalEntities: null };
}

/**
 * Whether this home render may end up in the CDN: a document render
 * (not the browser's own fetch after hydration) of a request with no
 * Cookie header at all, the same test `cache-policy.ts` applies.
 */
export function isShareableHomeRender(
  forDocument: boolean,
  cookieHeader: string | undefined,
): boolean {
  return forDocument && (cookieHeader ?? '').trim() === '';
}
